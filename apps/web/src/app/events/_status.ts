import type { BadgeColor } from "@/components/ui/badge";

export function eventStatusLabel(status: string) {
  const words = status.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function eventStatusColor(status: string): BadgeColor {
  switch (status) {
    case 'PUBLISHED': return 'emerald';
    case 'PENDING_APPROVAL': return 'amber';
    case 'CANCELLED': return 'red';
    default: return 'gray';
  }
}
