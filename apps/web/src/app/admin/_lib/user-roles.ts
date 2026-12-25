import { titleCaseEnum } from '~/apps/shared/labels';
import { type AppRole, canGrantRole } from '~/apps/shared/roles';

type AssignableRole = {
  role: AppRole;
  label: string;
};

const ASSIGNABLE_ROLES: AssignableRole[] = (
  ['STUDENT_ADMIN', 'TEACHER', 'SPONSOR', 'SUPPORT_STAFF', 'ADMIN'] as const
).map((role) => ({ role, label: titleCaseEnum(role) }));

export function getAssignableRoleOptions(isSuperAdmin: boolean) {
  return ASSIGNABLE_ROLES.filter((item) => canGrantRole(isSuperAdmin, item.role));
}
