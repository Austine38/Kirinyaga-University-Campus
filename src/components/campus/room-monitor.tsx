import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { FilesetResolver, ObjectDetector } from "@mediapipe/tasks-vision";
import { Button } from "@/components/ui/button";
import { getRoomMonitorData, recordRoomSensorReading } from "@/lib/campus/server";

type Point = { x: number; y: number };
type Layout = { rows: number; columns: number; seatPoints: Record<string, Point>; entryLine: [Point, Point] | null; entrySide: Point | null };
type Box = { label: string; score: number; x: number; y: number; width: number; height: number };
type Track = { x: number; y: number; side: number; crossedAt: number };
const STORAGE_KEY = "ku-room-camera-layout-v1";
const DEFAULT_LAYOUT: Layout = { rows: 5, columns: 8, seatPoints: {}, entryLine: null, entrySide: null };
const WASM_URL = "/mediapipe/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float32/1/efficientdet_lite2.tflite";

function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }
function seatId(row: number, col: number) { return String.fromCharCode(65 + row) + String(col + 1); }
function distance(a: Point, b: Point) { return Math.hypot(a.x - b.x, a.y - b.y); }
function lineSide(p: Point, line: [Point, Point]) {
  return (line[1].x - line[0].x) * (p.y - line[0].y) - (line[1].y - line[0].y) * (p.x - line[0].x);
}
function readLayout(roomId: string): Layout {
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORAGE_KEY}:${roomId}`) ?? "null") as Partial<Layout> | null;
    if (!saved) return DEFAULT_LAYOUT;
    return {
      rows: clamp(Number(saved.rows) || 5, 1, 16),
      columns: clamp(Number(saved.columns) || 8, 1, 16),
      seatPoints: saved.seatPoints && typeof saved.seatPoints === "object" ? saved.seatPoints : {},
      entryLine: Array.isArray(saved.entryLine) && saved.entryLine.length === 2 ? saved.entryLine as [Point, Point] : null,
      entrySide: saved.entrySide && typeof saved.entrySide === "object" ? saved.entrySide : null,
    };
  } catch { return DEFAULT_LAYOUT; }
}

type RoomSensorRow = {
  id: string; code: string; name: string; capacity: number; building: string;
  sensor_id: string | null; external_device_id: string | null; sensor_status: string | null;
  sensor_last_seen: string | null; sensor_occupants: number | null; sensor_recorded_at: string | null;
};

export function RoomMonitor() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const layoutRef = useRef(DEFAULT_LAYOUT);
  const tracksRef = useRef<Track[]>([]);
  const countHistoryRef = useRef<number[]>([]);
  const seatStabilityRef = useRef<Record<string, number>>({});
  const [stablePeopleCount, setStablePeopleCount] = useState(0);
  const [stableOccupied, setStableOccupied] = useState<string[]>([]);
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);
  const [loaded, setLoaded] = useState(false);
  const [streamOn, setStreamOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [vision, setVision] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [detections, setDetections] = useState<Box[]>([]);
  const [crossings, setCrossings] = useState({ in: 0, out: 0 });
  const [mode, setMode] = useState<"off" | "seats" | "entry">("off");
  const [selectedSeat, setSelectedSeat] = useState("");
  const [cameraConsent, setCameraConsent] = useState(false);
  const [entryPoints, setEntryPoints] = useState<Point[]>([]);
  const [roomRows, setRoomRows] = useState<RoomSensorRow[]>([]);
  const [roomId, setRoomId] = useState("");
  const [sensorId, setSensorId] = useState("");
  const [sensorError, setSensorError] = useState("");
  const lastSensorWrite = useRef<{ roomId: string; sensorId: string; count: number; at: number } | null>(null);
  layoutRef.current = layout;

  useEffect(() => {
    let cancelled = false;
    void getRoomMonitorData().then((result) => {
      if (cancelled) return;
      const rows = result.rooms as unknown as RoomSensorRow[];
      setRoomRows(rows);
      const initialRoom = rows.find((row) => row.code === "NW-101")?.id ?? rows[0]?.id ?? "";
      setRoomId(initialRoom);
      const initialSensor = rows.find((row) => row.id === initialRoom && row.sensor_id)?.sensor_id ?? "";
      setSensorId(initialSensor);
    }).catch((cause) => {
      if (!cancelled) setSensorError(cause instanceof Error ? cause.message : "Room sensor fields could not be loaded.");
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!roomId) return;
    setLayout(readLayout(roomId));
    setLoaded(true);
    seatStabilityRef.current = {};
    setStableOccupied([]);
    setSelectedSeat("");
  }, [roomId]);
  useEffect(() => {
    if (loaded && roomId) localStorage.setItem(`${STORAGE_KEY}:${roomId}`, JSON.stringify(layout));
  }, [layout, loaded, roomId]);

  useEffect(() => {
    if (!streamOn || vision !== "ready" || !roomId || !sensorId) return;
    const previous = lastSensorWrite.current;
    if (previous?.roomId === roomId && previous.sensorId === sensorId && previous.count === stablePeopleCount) return;
    const timer = window.setTimeout(() => {
      void recordRoomSensorReading({ data: { roomId, sensorId, occupants: stablePeopleCount } })
        .then(() => {
          lastSensorWrite.current = { roomId, sensorId, count: stablePeopleCount, at: Date.now() };
          setSensorError("");
          setRoomRows((current) => current.map((row) => row.id === roomId && row.sensor_id === sensorId
            ? { ...row, sensor_status: "online", sensor_last_seen: new Date().toISOString(), sensor_occupants: stablePeopleCount, sensor_recorded_at: new Date().toISOString() }
            : row));
        })
        .catch((cause) => setSensorError(cause instanceof Error ? cause.message : "Could not save the camera sensor reading."));
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [streamOn, vision, roomId, sensorId, stablePeopleCount]);

  useEffect(() => {
    if (!streamOn) return;
    let cancelled = false;
    let raf = 0;
    let busy = false;
    let last = 0;
    let detector: ObjectDetector | null = null;
    const setup = async () => {
      setVision("loading");
      setError("");
      try {
        const files = await FilesetResolver.forVisionTasks(WASM_URL);
        try {
          detector = await ObjectDetector.createFromOptions(files, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
            runningMode: "VIDEO", scoreThreshold: 0.20, maxResults: 100,
          });
        } catch {
          detector = await ObjectDetector.createFromOptions(files, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
            runningMode: "VIDEO", scoreThreshold: 0.20, maxResults: 100,
          });
        }
        if (cancelled) { detector.close(); return; }
        setVision("ready");
        const scan = () => {
          raf = requestAnimationFrame(scan);
          const video = videoRef.current;
          const now = performance.now();
          if (!video || video.readyState < 2 || busy || now - last < 520) return;
          busy = true;
          last = now;
          try {
            const result = detector?.detectForVideo(video, Math.round(now));
            const width = video.videoWidth || 1;
            const height = video.videoHeight || 1;
            const current: Box[] = (result?.detections ?? []).flatMap((item) => {
              const box = item.boundingBox;
              const category = item.categories[0];
              if (!box || !category) return [];
              const label = category.categoryName.toLowerCase();
              if (category.score < (label === "person" ? 0.28 : 0.38)) return [];
              return [{
                label, score: category.score,
                x: clamp(box.originX / width, 0, 1), y: clamp(box.originY / height, 0, 1),
                width: clamp(box.width / width, 0, 1), height: clamp(box.height / height, 0, 1),
              }];
            });
            const people = current.filter((item) => item.label === "person");
            const line = layoutRef.current.entryLine;
            const entrySide = layoutRef.current.entrySide;
            const roomSide = line && entrySide ? Math.sign(lineSide(entrySide, line)) : 0;
            let entered = 0;
            let exited = 0;
            const used = new Set<number>();
            const nextTracks: Track[] = [];
            for (const person of people) {
              const center = { x: person.x + person.width / 2, y: person.y + person.height / 2 };
              let match = -1;
              let nearest = 0.12;
              tracksRef.current.forEach((previous, index) => {
                const candidate = Math.hypot(center.x - previous.x, center.y - previous.y);
                if (!used.has(index) && candidate < nearest) { nearest = candidate; match = index; }
              });
              const currentSide = line ? lineSide(center, line) : 0;
              if (match >= 0) {
                used.add(match);
                const previous = tracksRef.current[match]!;
                let crossedAt = previous.crossedAt;
                if (line && Math.abs(currentSide) > 0.008 && Math.abs(previous.side) > 0.008 &&
                  Math.sign(currentSide) !== Math.sign(previous.side) && now - crossedAt > 1600) {
                  const movingIntoRoom = roomSide ? Math.sign(currentSide) === roomSide : previous.side < currentSide;
                  if (movingIntoRoom) entered++; else exited++;
                  crossedAt = now;
                }
                nextTracks.push({ ...center, side: currentSide, crossedAt });
              } else nextTracks.push({ ...center, side: currentSide, crossedAt: 0 });
            }
            tracksRef.current = nextTracks;
            setDetections(current);
            const history = [...countHistoryRef.current, people.length].slice(-5);
            countHistoryRef.current = history;
            const sortedCounts = [...history].sort((a, b) => a - b);
            setStablePeopleCount(sortedCounts[Math.floor(sortedCounts.length / 2)] ?? 0);

            const mappedSeats = Object.entries(layoutRef.current.seatPoints);
            const observed = new Set<string>();
            for (const person of people) {
              const center = { x: person.x + person.width / 2, y: person.y + person.height / 2 };
              let nearest = 1.15;
              let target = "";
              for (const [id, point] of mappedSeats) {
                if (observed.has(id)) continue;
                const dx = (center.x - point.x) / Math.max(0.035, person.width * 0.48);
                const dy = (center.y - point.y) / Math.max(0.035, person.height * 0.42);
                const candidate = Math.hypot(dx, dy);
                if (candidate < nearest) { nearest = candidate; target = id; }
              }
              if (target) observed.add(target);
            }
            const mappedIds = new Set(mappedSeats.map(([id]) => id));
            const stability = Object.fromEntries(Object.entries(seatStabilityRef.current).filter(([id]) => mappedIds.has(id)));
            for (const [id] of mappedSeats) {
              const wasOccupied = (stability[id] ?? 0) >= 2;
              stability[id] = clamp((stability[id] ?? 0) + (observed.has(id) ? 1 : -1), 0, 3);
              if (wasOccupied && !observed.has(id)) stability[id] = Math.max(1, stability[id]!);
            }
            seatStabilityRef.current = stability;
            setStableOccupied(Object.entries(stability).filter(([, value]) => value >= 2).map(([id]) => id));
            if (entered || exited) setCrossings((value) => ({ in: value.in + entered, out: value.out + exited }));
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Camera analysis stopped unexpectedly.");
            setVision("error");
          } finally { busy = false; }
        };
        raf = requestAnimationFrame(scan);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "The vision model could not start.");
          setVision("error");
        }
      }
    };
    void setup();
    return () => { cancelled = true; cancelAnimationFrame(raf); detector?.close(); };
  }, [streamOn]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const seats = useMemo(() => Array.from({ length: layout.rows * layout.columns }, (_, index) => ({
    id: seatId(Math.floor(index / layout.columns), index % layout.columns),
    row: Math.floor(index / layout.columns), col: index % layout.columns,
  })), [layout.rows, layout.columns]);
  const mapped = seats.filter((seat) => Boolean(layout.seatPoints[seat.id]));
  const people = detections.filter((item) => item.label === "person");
  const occupied = useMemo(() => new Set(stableOccupied), [stableOccupied]);
  const amenities = useMemo(() => {
    const names: Record<string, string> = {
      chair: "Chairs", "dining table": "Tables", couch: "Sofas", tv: "Displays",
      laptop: "Laptops", book: "Books", bottle: "Bottles", backpack: "Bags",
    };
    const counts: Record<string, number> = {};
    detections.forEach((item) => { const name = names[item.label]; if (name) counts[name] = (counts[name] ?? 0) + 1; });
    return Object.entries(counts);
  }, [detections]);
  const selectedRoom = roomRows.find((row) => row.id === roomId);
  const sensorsForRoom = roomRows.filter((row) => row.id === roomId && row.sensor_id);
  const selectedSensor = sensorsForRoom.find((row) => row.sensor_id === sensorId);

  async function startCamera() {
    setError("");
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access requires a current browser on HTTPS or localhost.");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } },
      });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      tracksRef.current = [];
      setCrossings({ in: 0, out: 0 });
      setDetections([]);
      setStreamOn(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Camera permission was not granted.");
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    } finally { setStarting(false); }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStreamOn(false);
    setVision("idle");
    setDetections([]);
    setCrossings({ in: 0, out: 0 });
    setMode("off");
    setSelectedSeat("");
    setEntryPoints([]);
  }

  function placePoint(event: MouseEvent<HTMLButtonElement>) {
    if (mode === "off") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = { x: clamp((event.clientX - rect.left) / rect.width, 0, 1), y: clamp((event.clientY - rect.top) / rect.height, 0, 1) };
    if (mode === "seats") {
      if (!selectedSeat) return;
      setLayout((current) => ({ ...current, seatPoints: { ...current.seatPoints, [selectedSeat]: point } }));
      setSelectedSeat("");
    } else {
      const next = [...entryPoints, point].slice(-3);
      setEntryPoints(next);
      if (next.length === 3) {
        setLayout((current) => ({ ...current, entryLine: [next[0]!, next[1]!], entrySide: next[2]! }));
        setEntryPoints([]);
        setMode("off");
      }
    }
  }

  const live = streamOn && vision === "ready";
  const provisional = entryPoints.length >= 2 ? [entryPoints[0]!, entryPoints[1]!] as [Point, Point] : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-panel sm:flex-row sm:items-end sm:justify-between md:p-7">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-green">Single-room live sensor</p>
          <h2 className="text-3xl leading-tight text-brand-blue">{selectedRoom ? `${selectedRoom.code} · ${selectedRoom.name}` : "Room camera and sensors"}</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">Camera setup follows the selected room and its assigned sensor field data.</p>
        </div>
        <span className="flex items-center gap-2 self-start rounded-full border border-line px-3 py-2 text-sm sm:self-auto">
          <span className={"size-2 rounded-full " + (live ? "animate-pulse bg-brand-green" : "bg-subtle")} />
          {live ? "Live analysis" : streamOn ? "Camera on · loading model" : "Camera offline"}
        </span>
      </header>

      <section className="grid gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:grid-cols-2">
        <label className="text-sm font-medium text-brand-blue">Room
          <select className="field mt-1" value={roomId} onChange={(event) => {
            const nextRoomId = event.target.value;
            setRoomId(nextRoomId);
            setSensorId(roomRows.find((row) => row.id === nextRoomId && row.sensor_id)?.sensor_id ?? "");
            lastSensorWrite.current = null;
          }}>
            {[...new Map(roomRows.map((row) => [row.id, row])).values()].map((room) => (
              <option key={room.id} value={room.id}>{room.code} · {room.name} ({room.building})</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-brand-blue">Assigned sensor
          <select className="field mt-1" value={sensorId} onChange={(event) => { setSensorId(event.target.value); lastSensorWrite.current = null; }} disabled={!sensorsForRoom.length}>
            <option value="">No sensor assigned</option>
            {sensorsForRoom.map((sensor) => <option key={sensor.sensor_id} value={sensor.sensor_id ?? ""}>{sensor.external_device_id} · {sensor.sensor_status ?? "offline"}</option>)}
          </select>
        </label>
        <p className="text-xs text-muted sm:col-span-2" aria-live="polite">
          {selectedSensor?.sensor_recorded_at
            ? `Latest sensor reading: ${selectedSensor.sensor_occupants ?? 0} occupants · ${new Date(selectedSensor.sensor_recorded_at).toLocaleString()}`
            : sensorId ? "No field readings recorded for this sensor yet." : "Assign a sensor to this room in Campus data to save camera counts as sensor readings."}
        </p>
      </section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric label="People in room" value={live ? String(stablePeopleCount) : "—"} detail="Smoothed live person count" />
        <Metric label="Seats occupied" value={live && mapped.length ? String(occupied.size) : "—"} detail={mapped.length + " of " + seats.length + " seats mapped"} />
        <Metric label="Sensor field value" value={selectedSensor?.sensor_occupants == null ? "—" : String(selectedSensor.sensor_occupants)} detail={selectedSensor?.external_device_id ?? "No linked sensor"} />
        <Metric label="Entered" value={String(crossings.in)} detail="This camera session" />
        <Metric label="Exited" value={String(crossings.out)} detail="This camera session" />
      </dl>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.85fr)]">
        <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 md:px-5">
            <div><h3 className="font-semibold text-brand-blue">Room camera</h3><p className="text-xs text-muted">Live preview in this browser</p></div>
            <Button type="button" onClick={streamOn ? stopCamera : startCamera} disabled={starting || (!streamOn && !cameraConsent)} variant={streamOn ? "danger" : "primary"}>
              {starting ? "Connecting…" : streamOn ? "Stop camera" : "Start camera"}
            </Button>
          </div>
          <div className="p-3 md:p-4">
            <label className="mb-3 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-bg p-3 text-sm text-muted">
              <input type="checkbox" className="mt-1 size-4 accent-brand-green" checked={cameraConsent}
                onChange={(event) => { setCameraConsent(event.target.checked); if (!event.target.checked && streamOn) stopCamera(); }} />
              <span>I have permission to monitor this room and have informed occupants. I understand the live feed stays on this device, while MediaPipe may send usage and performance metrics to Google.</span>
            </label>
            <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-950">
              <video ref={videoRef} autoPlay muted playsInline aria-label="Live room camera preview"
                className={"absolute inset-0 h-full w-full " + (streamOn ? "opacity-100" : "opacity-0")} style={{ objectFit: "fill" }} />
              {!streamOn ? <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
                <div className="max-w-sm"><CameraIcon /><p className="mt-3 font-semibold">Camera is off</p><p className="mt-1 text-sm text-white/70">Start the camera to see the room and begin live detection.</p></div>
              </div> : null}
              {detections.map((item, index) => <div key={item.label + index}
                className={"pointer-events-none absolute border " + (item.label === "person" ? "border-emerald-300" : "border-sky-300/80")}
                style={{ left: (item.x * 100) + "%", top: (item.y * 100) + "%", width: (item.width * 100) + "%", height: (item.height * 100) + "%" }}>
                <span className={"absolute left-0 top-0 -translate-y-full whitespace-nowrap px-1 py-0.5 text-[10px] font-semibold text-white " + (item.label === "person" ? "bg-emerald-700" : "bg-sky-800")}>
                  {item.label === "person" ? "Person " + Math.round(item.score * 100) + "%" : item.label}
                </span>
              </div>)}
              {Object.entries(layout.seatPoints).map(([id, point]) => <span key={id}
                className="pointer-events-none absolute z-10 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-brand-green/90"
                style={{ left: (point.x * 100) + "%", top: (point.y * 100) + "%" }} />)}
              {selectedSeat && layout.seatPoints[selectedSeat] ? <span className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded bg-brand-green px-1.5 py-0.5 text-[10px] font-bold text-white"
                style={{ left: (layout.seatPoints[selectedSeat]!.x * 100) + "%", top: (layout.seatPoints[selectedSeat]!.y * 100) + "%" }}>{selectedSeat}</span> : null}
              {layout.entryLine ? <EntrySvg line={layout.entryLine} /> : null}
              {provisional ? <EntrySvg line={provisional} /> : null}
              {layout.entrySide ? <span className="pointer-events-none absolute z-10 rounded-full bg-amber-300 px-2 py-1 text-[10px] font-bold text-slate-900" style={{ left: (layout.entrySide.x * 100) + "%", top: (layout.entrySide.y * 100) + "%" }}>INSIDE</span> : null}
              {streamOn && mode !== "off" ? <button type="button" onClick={placePoint}
                className="absolute inset-0 z-20 cursor-crosshair bg-transparent"
                aria-label={mode === "seats" ? "Place the selected seat on the camera image" : "Place an entry line point"} /> : null}
            </div>
            {error ? <p role="alert" className="mt-3 rounded-lg border border-danger/20 bg-danger-soft p-3 text-sm text-danger">{error}</p> : null}
            {sensorError ? <p role="alert" className="mt-3 rounded-lg border border-danger/20 bg-danger-soft p-3 text-sm text-danger">{sensorError}</p> : null}
            {streamOn && vision === "loading" ? <p className="mt-3 text-sm text-muted">Loading the higher accuracy model. First start may take a little while; CPU-only laptops may analyze fewer frames per second.</p> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" variant={mode === "seats" ? "ink" : "secondary"} disabled={!streamOn} onClick={() => { setMode(mode === "seats" ? "off" : "seats"); setEntryPoints([]); }}>
                {mode === "seats" ? "Finish seat setup" : "Calibrate seats"}
              </Button>
              <Button type="button" variant={mode === "entry" ? "ink" : "secondary"} disabled={!streamOn} onClick={() => { setMode("entry"); setEntryPoints([]); setSelectedSeat(""); }}>
                {mode === "entry" ? "Tap two points…" : "Set entry line"}
              </Button>
              {layout.entryLine ? <Button type="button" variant="ghost" onClick={() => { setLayout((current) => ({ ...current, entryLine: null, entrySide: null })); setCrossings({ in: 0, out: 0 }); }}>Clear entry line</Button> : null}
            </div>
            {mode === "seats" ? <p className="mt-3 text-sm text-brand-blue" aria-live="polite">{selectedSeat ? "Tap where an occupant normally appears in seat " + selectedSeat + "." : "Choose a seat from the map, then tap its position in the camera picture."}</p>
              : mode === "entry" ? <p className="mt-3 text-sm text-brand-blue">{entryPoints.length < 2 ? "Tap two points across the doorway threshold." : "Now tap inside the room to set the entry direction."}</p>
                : <p className="mt-3 text-xs text-muted">{vision === "error" ? "The camera is on, but object detection could not start." : "Keep the laptop steady, use a wide unobstructed view, and map each seat at the occupant position. Counts and seats stabilize across several frames."}</p>}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm md:p-5">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs font-semibold uppercase tracking-wide text-brand-green">Physical layout</p><h3 className="mt-1 text-xl text-brand-blue">Seats by row and column</h3><p className="mt-1 text-sm text-muted">Set the room’s actual dimensions, then map seats to the camera.</p></div>
            <span className="rounded-full bg-brand-blue-soft px-3 py-1 text-xs font-medium text-brand-blue">{mapped.length}/{seats.length} mapped</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-muted">Rows<input className="field mt-1" type="number" min={1} max={16} value={layout.rows}
              onChange={(event) => setLayout((current) => ({ ...current, rows: clamp(Number(event.target.value) || 1, 1, 16) }))} /></label>
            <label className="text-xs font-medium text-muted">Seats per row<input className="field mt-1" type="number" min={1} max={16} value={layout.columns}
              onChange={(event) => setLayout((current) => ({ ...current, columns: clamp(Number(event.target.value) || 1, 1, 16) }))} /></label>
          </div>
          <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-bg p-3">
            <div className="mb-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted"><span>Front of room</span><span>Lectern</span></div>
            <div className="mx-auto mb-4 h-1.5 w-2/3 rounded-full bg-brand-blue/25" />
            <div className="space-y-2">
              {Array.from({ length: layout.rows }, (_, row) => <div key={row} className="flex items-center gap-2">
                <span className="w-5 shrink-0 text-center text-[10px] font-semibold text-muted">{String.fromCharCode(65 + row)}</span>
                <div className="grid min-w-max flex-1 gap-1.5" style={{ gridTemplateColumns: "repeat(" + layout.columns + ", minmax(2.1rem, 1fr))" }}>
                  {Array.from({ length: layout.columns }, (_, col) => {
                    const id = seatId(row, col);
                    const isOccupied = occupied.has(id);
                    const isMapped = Boolean(layout.seatPoints[id]);
                    const active = selectedSeat === id;
                    return <button key={id} type="button" aria-label={"Seat " + id + (isOccupied ? ", occupied" : isMapped ? ", clear" : ", not mapped")}
                      aria-pressed={active} onClick={() => { if (mode === "seats" && streamOn) setSelectedSeat(id); }}
                      className={"min-h-9 rounded-md border text-[10px] font-semibold transition-colors " +
                        (active ? "border-brand-blue bg-brand-blue text-white ring-2 ring-brand-blue/20" :
                          isOccupied ? "border-emerald-700 bg-emerald-700 text-white" :
                            isMapped ? "border-brand-green/40 bg-pine-soft text-brand-green" : "border-line-strong bg-white text-muted")}>
                      {col + 1}
                    </button>;
                  })}
                </div>
              </div>)}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted"><Legend color="bg-emerald-700" label="Occupied" /><Legend color="bg-pine-soft border border-brand-green/40" label="Mapped" /><Legend color="bg-white border border-line-strong" label="Not mapped" /></div>
          {!streamOn ? <p className="mt-4 rounded-lg bg-brand-blue-soft p-3 text-sm text-brand-blue">Start the camera to map seats and see actual occupancy.</p> : null}
          {mapped.length ? <Button className="mt-3" type="button" variant="ghost" onClick={() => setLayout((current) => ({ ...current, seatPoints: {} }))}>Clear seat mapping</Button> : null}
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-green">Room features</p><h3 className="mt-1 text-xl text-brand-blue">Objects detected in view</h3>
          <p className="mt-1 text-sm text-muted">Supported visible objects include chairs, tables, displays and laptops.</p>
          {amenities.length ? <div className="mt-4 flex flex-wrap gap-2">{amenities.map(([name, count]) => <span key={name} className="rounded-full border border-line bg-bg px-3 py-2 text-sm text-ink">{name} <strong className="ml-1 tabular-nums text-brand-blue">{count}</strong></span>)}</div>
            : <p className="mt-4 rounded-lg bg-bg p-3 text-sm text-muted">{live ? "No supported room objects detected in the current view." : "Start live analysis to identify supported room objects."}</p>}
        </section>
        <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-green">Local demo</p><h3 className="mt-1 text-xl text-brand-blue">Live, anonymous monitoring</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>• The live camera picture is shown here; this app does not save or upload video.</li>
            <li>• MediaPipe may send usage and performance metrics to Google; camera frames are not sent.</li>
            <li>• Counts reset when the camera session ends; the seat map is stored on this laptop.</li>
            <li>• People are counted anonymously. This demo does not match faces to identities.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-xl border border-line bg-surface p-4 shadow-sm"><dt className="text-xs font-medium text-muted">{label}</dt><dd className="mt-2 font-display text-3xl leading-none tabular-nums text-brand-blue">{value}</dd><p className="mt-2 text-xs text-muted">{detail}</p></div>;
}
function Legend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={"size-3 rounded-sm " + color} />{label}</span>;
}
function EntrySvg({ line }: { line: [Point, Point] }) {
  return <svg className="pointer-events-none absolute inset-0 h-full w-full"><line x1={(line[0].x * 100) + "%"} y1={(line[0].y * 100) + "%"} x2={(line[1].x * 100) + "%"} y2={(line[1].y * 100) + "%"} stroke="#facc15" strokeWidth="4" strokeDasharray="10 6" /><text x={(line[0].x * 100) + "%"} y={(line[0].y * 100) + "%"} fill="#facc15" fontSize="13" fontWeight="700">ENTRY LINE</text></svg>;
}
function CameraIcon() {
  return <svg viewBox="0 0 48 48" className="mx-auto size-12 text-white/70" fill="none" aria-hidden="true"><rect x="5" y="11" width="27" height="26" rx="5" stroke="currentColor" strokeWidth="2" /><path d="m32 19 11-6v22l-11-6" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><circle cx="18.5" cy="24" r="6" stroke="currentColor" strokeWidth="2" /></svg>;
}
