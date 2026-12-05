import { useState } from 'react';
import type { FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { BoardingWorkspaceShell } from '@/components/boarding/BoardingWorkspaceShell';
import { useBoardingWorkspace } from '@/components/boarding/useBoardingWorkspace';
import { EmptyState } from '@/components/common/EmptyState';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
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
import { createBoardingHostel, updateBoardingHostel } from '@/lib/api';
import type { BoardingHostelGender } from '@/types/types';

export default function BoardingHostelsPage() {
  const workspace = useBoardingWorkspace();
  const {
    canManageBoarding,
    branchId,
    hostels,
    rooms,
    beds,
    roomById,
    staffOptions,
    saving,
    runAction,
  } = workspace;

  const [hostelName, setHostelName] = useState('');
  const [hostelGender, setHostelGender] = useState<BoardingHostelGender | ''>('');
  const [hostelHeadStaff, setHostelHeadStaff] = useState('');

  const hostelsPagination = usePagination(hostels);

  async function saveHostel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = hostelName.trim();
    if (!branchId || !name || (hostelGender !== 'MALE' && hostelGender !== 'FEMALE')) {
      toast.error('Choose a branch, enter a hostel name and select its gender.');
      return;
    }
    const saved = await runAction(
      () =>
        createBoardingHostel({
          branch_id: branchId,
          name,
          gender: hostelGender,
          head_staff_id: hostelHeadStaff || null,
        }),
      'Hostel created.'
    );
    if (saved) {
      setHostelName('');
      setHostelGender('');
      setHostelHeadStaff('');
    }
  }

  return (
    <BoardingWorkspaceShell
      workspace={workspace}
      title="Hostels"
      description="Manage boys’ and girls’ hostels by branch. Bed capacity is calculated from rooms and beds."
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Hostels</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 p-4 sm:p-6">
          {hostels.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Hostel</th>
                      <th className="px-3 py-2 font-medium">Gender</th>
                      <th className="px-3 py-2 font-medium">Rooms</th>
                      <th className="px-3 py-2 font-medium">Boarding beds</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      {canManageBoarding ? <th className="px-3 py-2" /> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {hostelsPagination.pageItems.map((hostel) => {
                      const hostelRooms = rooms.filter((room) => room.hostel_id === hostel.id);
                      const hostelBedCount = beds.filter((bed) => {
                        const room = roomById.get(bed.room_id);
                        return (
                          bed.hostel_id === hostel.id &&
                          room?.is_active === true &&
                          (room.type === 'DORM' || room.type === 'CUBICLE')
                        );
                      }).length;
                      return (
                        <tr key={hostel.id} className="border-b border-border/70 last:border-0">
                          <td className="px-3 py-3 font-medium">{hostel.name}</td>
                          <td className="px-3 py-3 text-muted-foreground">
                            {hostel.gender === 'MALE' ? 'Boys' : 'Girls'}
                          </td>
                          <td className="px-3 py-3 tabular-nums">{hostelRooms.length}</td>
                          <td className="px-3 py-3 tabular-nums">{hostelBedCount}</td>
                          <td className="px-3 py-3">
                            <span
                              className={hostel.is_active ? 'text-success' : 'text-muted-foreground'}
                            >
                              {hostel.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          {canManageBoarding ? (
                            <td className="px-3 py-3 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={saving}
                                onClick={() =>
                                  void runAction(
                                    () =>
                                      updateBoardingHostel(hostel.id, {
                                        name: hostel.name,
                                        head_staff_id: hostel.head_staff_id,
                                        is_active: !hostel.is_active,
                                      }),
                                    hostel.is_active ? 'Hostel deactivated.' : 'Hostel activated.'
                                  )
                                }
                              >
                                {hostel.is_active ? 'Deactivate' : 'Activate'}
                              </Button>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={hostelsPagination.page}
                pageSize={hostelsPagination.pageSize}
                totalItems={hostelsPagination.totalItems}
                onPageChange={hostelsPagination.setPage}
                onPageSizeChange={hostelsPagination.setPageSize}
                itemLabel="hostels"
              />
            </>
          ) : (
            <EmptyState
              title="No hostels yet"
              description="Create the first hostel for this branch. Rooms and beds will define its capacity."
            />
          )}

          {canManageBoarding ? (
            <form
              onSubmit={(event) => void saveHostel(event)}
              className="grid gap-4 border-t border-border pt-5 md:grid-cols-2"
            >
              <div className="flex flex-col justify-end">
                <FloatingInput
                  id="hostel-name"
                  label="Hostel name"
                  value={hostelName}
                  onChange={(event) => setHostelName(event.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hostel-gender">Hostel gender</Label>
                <Select
                  value={hostelGender}
                  onValueChange={(value) => {
                    if (value === 'MALE' || value === 'FEMALE') setHostelGender(value);
                  }}
                >
                  <SelectTrigger id="hostel-gender">
                    <SelectValue placeholder="Choose gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MALE">Boys’ hostel</SelectItem>
                    <SelectItem value="FEMALE">Girls’ hostel</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {staffOptions.length ? (
                <div className="space-y-2">
                  <Label htmlFor="head-staff">House master / mistress</Label>
                  <Select
                    value={hostelHeadStaff || 'none'}
                    onValueChange={(value) => setHostelHeadStaff(value === 'none' ? '' : value)}
                  >
                    <SelectTrigger id="head-staff">
                      <SelectValue placeholder="Optional" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not assigned</SelectItem>
                      {staffOptions.map((staff) => (
                        <SelectItem key={staff.id} value={staff.id}>
                          {staff.first_name} {staff.last_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              <div className="flex items-end justify-end">
                <Button type="submit" disabled={saving || !branchId}>
                  <Plus />
                  Create hostel
                </Button>
              </div>
            </form>
          ) : (
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">
              Hostel records are created and deactivated by a tenant-wide Boarding manager.
            </p>
          )}
        </CardContent>
      </Card>
    </BoardingWorkspaceShell>
  );
}
