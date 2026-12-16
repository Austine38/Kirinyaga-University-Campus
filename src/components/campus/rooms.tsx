import { RoomMonitor } from "@/components/campus/room-monitor";

export function Rooms(_props: { onOpenAttendance: (sessionId?: string) => void }) {
  return <RoomMonitor />;
}
