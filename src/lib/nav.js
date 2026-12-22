import {
  Activity,
  BarChart3,
  Bot,
  CalendarHeart,
  ClipboardList,
  Droplets,
  HeartHandshake,
  ScrollText,
  Settings,
  Users,
} from 'lucide-react';

export const ALL_NAV = [
  { id: 'dashboard', label: 'Command Center', icon: Activity, roles: ['admin', 'hospital'] },
  { id: 'donor-portal', label: 'Donor Portal', icon: HeartHandshake, roles: ['donor'] },
  { id: 'inventory', label: 'Blood Inventory', icon: Droplets, roles: ['admin', 'hospital', 'donor'] },
  { id: 'donors', label: 'Donor Registry', icon: Users, roles: ['admin', 'hospital'] },
  { id: 'requests', label: 'Hospital Requests', icon: ClipboardList, roles: ['admin', 'hospital', 'donor'] },
  { id: 'campaigns', label: 'Blood Drives', icon: CalendarHeart, roles: ['admin', 'hospital', 'donor'] },
  { id: 'ai', label: 'AI Copilot', icon: Bot, roles: ['admin', 'hospital', 'donor'], badge: 'AI' },
  { id: 'reports', label: 'Analytics & Reports', icon: BarChart3, roles: ['admin', 'hospital'] },
  { id: 'audit', label: 'Audit Trail', icon: ScrollText, roles: ['admin'] },
  { id: 'settings', label: 'Users & Settings', icon: Settings, roles: ['admin'] },
];

export function getScreensForRole(role) {
  return ALL_NAV.filter((item) => item.roles.includes(role));
}
