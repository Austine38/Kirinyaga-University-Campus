-- Give the sample NW-101 camera setup a real campus sensor identity.
insert into sensors (id, room_id, external_device_id, status)
select 'sensor-nw101-room-camera', r.id, 'NW101-CAMERA-01', 'offline'
from rooms r
where r.code = 'NW-101'
on conflict (external_device_id) do update
set room_id = excluded.room_id;
