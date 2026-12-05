import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { BoardingWorkspaceShell } from '@/components/boarding/BoardingWorkspaceShell';
import { studentLabel, useBoardingWorkspace } from '@/components/boarding/useBoardingWorkspace';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FloatingInput } from '@/components/ui/floating-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { generateBoardingRoomsAndBeds, updateBoardingBedStatus } from '@/lib/api';
import type { BoardingBedRecordStatus, BoardingRoomType } from '@/types/types';

const BED_STATUSES: BoardingBedRecordStatus[] = ['AVAILABLE', 'MAINTENANCE', 'RESERVED'];
const ROOM_TYPES: BoardingRoomType[] = ['DORM', 'CUBICLE', 'SICK_ROOM', 'STAFF'];

function isOneOf<T extends string>(options: readonly T[], value: string): value is T {
  return options.some((option) => option === value);
}

function roomTypeLabel(type: BoardingRoomType): string {
  return {
    DORM: 'Dormitory',
    CUBICLE: 'Cubicle',
    SICK_ROOM: 'Sick room',
    STAFF: 'Staff room',
  }[type];
}

export default function BoardingRoomsPage() {
  const workspace = useBoardingWorkspace();
  const { hostels, rooms, beds, studentById, assignmentByBed, saving, runAction } = workspace;

  const [selectedHostelId, setSelectedHostelId] = useState('');
  const [roomPrefix, setRoomPrefix] = useState('Room');
  const [firstRoomNumber, setFirstRoomNumber] = useState('1');
  const [roomCount, setRoomCount] = useState('4');
  const [bedsPerRoom, setBedsPerRoom] = useState('4');
  const [roomFloor, setRoomFloor] = useState('');
  const [roomType, setRoomType] = useState<BoardingRoomType>('DORM');

  const selectedHostel =
    hostels.find((hostel) => hostel.id === selectedHostelId) ?? hostels[0] ?? null;
  const selectedHostelRooms = rooms.filter((room) => room.hostel_id === selectedHostel?.id);
  const selectedHostelBeds = beds.filter((bed) => bed.hostel_id === selectedHostel?.id);

  async function saveRoomBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const first = Number(firstRoomNumber);
    const count = Number(roomCount);
    const perRoom = Number(bedsPerRoom);
    if (
      !selectedHostel ||
      !Number.isInteger(first) ||
      !Number.isInteger(count) ||
      !Number.isInteger(perRoom)
    ) {
      toast.error('Choose a hostel and enter whole numbers for rooms and beds.');
      return;
    }
    await runAction(
      () =>
        generateBoardingRoomsAndBeds({
          hostel_id: selectedHostel.id,
          room_prefix: roomPrefix,
          first_room_number: first,
          room_count: count,
          beds_per_room: perRoom,
          floor: roomFloor,
          room_type: roomType,
        }),
      'Rooms and beds created.'
    );
  }

  return (
    <BoardingWorkspaceShell
      workspace={workspace}
      title="Rooms & beds"
      description="Generate rooms in batches and manage bed availability. Occupancy is derived from active allocations."
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Rooms & beds</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 p-4 sm:p-6">
          {hostels.length ? (
            <>
              <div className="max-w-sm space-y-2">
                <Label htmlFor="room-hostel">Hostel</Label>
                <Select value={selectedHostel?.id ?? ''} onValueChange={setSelectedHostelId}>
                  <SelectTrigger id="room-hostel">
                    <SelectValue placeholder="Choose hostel" />
                  </SelectTrigger>
                  <SelectContent>
                    {hostels.map((hostel) => (
                      <SelectItem key={hostel.id} value={hostel.id}>
                        {hostel.name} · {hostel.gender === 'MALE' ? 'Boys' : 'Girls'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <form
                onSubmit={(event) => void saveRoomBatch(event)}
                className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                <FloatingInput
                  id="room-prefix"
                  label="Room name prefix"
                  value={roomPrefix}
                  onChange={(event) => setRoomPrefix(event.target.value)}
                  required
                />
                <FloatingInput
                  id="first-room-number"
                  label="First room number"
                  type="number"
                  min="1"
                  value={firstRoomNumber}
                  onChange={(event) => setFirstRoomNumber(event.target.value)}
                  required
                />
                <FloatingInput
                  id="room-count"
                  label="Number of rooms"
                  type="number"
                  min="1"
                  max="100"
                  value={roomCount}
                  onChange={(event) => setRoomCount(event.target.value)}
                  required
                />
                <FloatingInput
                  id="beds-per-room"
                  label="Beds per room"
                  type="number"
                  min="1"
                  max="20"
                  value={bedsPerRoom}
                  onChange={(event) => setBedsPerRoom(event.target.value)}
                  required
                />
                <FloatingInput
                  id="room-floor"
                  label="Floor (optional)"
                  value={roomFloor}
                  onChange={(event) => setRoomFloor(event.target.value)}
                />
                <div className="space-y-2">
                  <Label htmlFor="room-type">Room type</Label>
                  <Select
                    value={roomType}
                    onValueChange={(value) => {
                      if (isOneOf(ROOM_TYPES, value)) setRoomType(value);
                    }}
                  >
                    <SelectTrigger id="room-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROOM_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {roomTypeLabel(type)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end sm:col-span-2 lg:col-span-3">
                  <Button type="submit" disabled={saving || !selectedHostel?.is_active}>
                    Generate rooms and beds
                  </Button>
                </div>
              </form>

              {selectedHostelRooms.length ? (
                <div className="space-y-4">
                  {selectedHostelRooms.map((room) => {
                    const roomBeds = selectedHostelBeds.filter((bed) => bed.room_id === room.id);
                    return (
                      <section key={room.id} className="border-t border-border pt-4">
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-semibold">{room.name}</h3>
                          <p className="text-xs tabular-nums text-muted-foreground">
                            {roomTypeLabel(room.type)}
                            {room.floor ? ` · ${room.floor}` : ''} · {roomBeds.length} beds
                          </p>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {roomBeds.map((bed) => {
                            const occupant = assignmentByBed.get(bed.id);
                            const occupied = Boolean(occupant);
                            return (
                              <div
                                key={bed.id}
                                className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium">{bed.label}</p>
                                  <p className="truncate text-xs text-muted-foreground">
                                    {occupied
                                      ? studentLabel(studentById.get(occupant?.student_id ?? ''))
                                      : bed.status.toLowerCase()}
                                  </p>
                                </div>
                                {occupied ? (
                                  <span className="shrink-0 rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                                    Occupied
                                  </span>
                                ) : (
                                  <Select
                                    value={bed.status}
                                    onValueChange={(value) => {
                                      if (isOneOf(BED_STATUSES, value)) {
                                        void runAction(
                                          () => updateBoardingBedStatus(bed.id, value),
                                          'Bed status updated.'
                                        );
                                      }
                                    }}
                                  >
                                    <SelectTrigger
                                      className="w-36"
                                      aria-label={`Status for ${bed.label}`}
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {BED_STATUSES.map((status) => (
                                        <SelectItem key={status} value={status}>
                                          {status === 'AVAILABLE'
                                            ? 'Available'
                                            : status === 'MAINTENANCE'
                                              ? 'Maintenance'
                                              : 'Reserved'}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  title="No rooms in this hostel"
                  description="Use the generator to create rooms and their beds. Bed count is the source of truth for capacity."
                />
              )}
            </>
          ) : (
            <EmptyState
              title="Create a hostel first"
              description="Room and bed records always belong to a hostel. Create a hostel before adding rooms."
              action={
                <Button asChild variant="outline">
                  <Link to="/boarding/hostels">Go to hostels</Link>
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>
    </BoardingWorkspaceShell>
  );
}
