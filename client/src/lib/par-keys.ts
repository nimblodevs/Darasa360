export interface ParentFilters {
  search?: string;
  limit?: number;
  offset?: number;
}

export const parKeys = {
  all: ['par'] as const,
  myProfile: () => [...parKeys.all, 'my-profile'] as const,
  myChildren: () => [...parKeys.all, 'my-children'] as const,
  child: (studentId: string) => [...parKeys.all, 'child', studentId] as const,
  studentGuardians: (studentId: string) =>
    [...parKeys.all, 'student', studentId, 'guardians'] as const,
  adminParents: (f: ParentFilters) => [...parKeys.all, 'admin', 'parents', f] as const,
  adminParent: (parentId: string) => [...parKeys.all, 'admin', 'parent', parentId] as const,
  reconcile: () => [...parKeys.all, 'reconcile'] as const,
};
