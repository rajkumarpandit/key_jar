import {
  Bot,
  BriefcaseBusiness,
  Building2,
  Landmark,
  Laptop,
  Mail,
  Plane,
  ShoppingBag,
  Shapes,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { PasswordCategory } from '../types/vault.ts';

export interface PasswordFieldConfig {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'email' | 'url' | 'secret';
  options?: string[];
  fullWidth?: boolean;
}

export interface PasswordCategoryConfig {
  id: PasswordCategory;
  label: string;
  shortLabel: string;
  badgeClass: string;
  cardBorderClass: string;
  cardBgClass: string;
  icon: LucideIcon;
  iconClass: string;
  fields: PasswordFieldConfig[];
}

export const PASSWORD_CATEGORIES: PasswordCategoryConfig[] = [
  {
    id: 'work_career',
    label: 'Work & Career',
    shortLabel: 'Work',
    badgeClass: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
    cardBorderClass: 'border-violet-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-violet-950/45',
    icon: BriefcaseBusiness,
    iconClass: 'border-violet-400/30 bg-violet-500/15 text-violet-300',
    fields: [
      { key: 'organization', label: 'Organization', placeholder: 'Company or recruiter' },
      { key: 'employeeId', label: 'Employee / Client ID', placeholder: 'Internal or client identifier' },
    ],
  },
  {
    id: 'email_communication',
    label: 'Email & Communication',
    shortLabel: 'Email',
    badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    cardBorderClass: 'border-sky-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/40',
    icon: Mail,
    iconClass: 'border-sky-400/30 bg-sky-500/15 text-sky-300',
    fields: [
      { key: 'provider', label: 'Provider', placeholder: 'Google / Microsoft / Zoho' },
      { key: 'recoveryEmail', label: 'Recovery Email', type: 'email' },
      { key: 'recoveryCode', label: 'Recovery Code', placeholder: 'One-time or backup code', type: 'secret', fullWidth: true },
    ],
  },
  {
    id: 'social_professional',
    label: 'Social & Professional',
    shortLabel: 'Social',
    badgeClass: 'border-pink-400/40 bg-pink-500/15 text-pink-200',
    cardBorderClass: 'border-pink-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-pink-950/40',
    icon: Users,
    iconClass: 'border-pink-400/30 bg-pink-500/15 text-pink-300',
    fields: [
      { key: 'handle', label: 'Profile Handle', placeholder: '@username' },
      { key: 'profileUrl', label: 'Profile URL', type: 'url', placeholder: 'https://' },
    ],
  },
  {
    id: 'ai_technology',
    label: 'AI & Technology',
    shortLabel: 'AI & Tech',
    badgeClass: 'border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200',
    cardBorderClass: 'border-fuchsia-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-fuchsia-950/40',
    icon: Bot,
    iconClass: 'border-fuchsia-400/30 bg-fuchsia-500/15 text-fuchsia-300',
    fields: [
      { key: 'workspace', label: 'Workspace / Organization', placeholder: 'Personal or company workspace' },
      { key: 'plan', label: 'Plan / Tier', placeholder: 'Free / Pro / Enterprise' },
      { key: 'apiKey', label: 'API Key', type: 'secret', placeholder: 'Only if the service requires one', fullWidth: true },
    ],
  },
  {
    id: 'device_ecosystem',
    label: 'Device & Ecosystem',
    shortLabel: 'Device',
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
    cardBorderClass: 'border-cyan-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/40',
    icon: Laptop,
    iconClass: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-300',
    fields: [
      { key: 'ecosystem', label: 'Device / Ecosystem', placeholder: 'Apple / Samsung / Google / Microsoft' },
      { key: 'deviceName', label: 'Device Name / Serial', placeholder: 'Optional device identifier' },
      { key: 'recoveryKey', label: 'Recovery Key', type: 'secret', fullWidth: true },
    ],
  },
  {
    id: 'finance_banking',
    label: 'Finance & Banking',
    shortLabel: 'Finance',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    cardBorderClass: 'border-emerald-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40',
    icon: Landmark,
    iconClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
    fields: [
      { key: 'institution', label: 'Bank / Institution', placeholder: 'Bank, broker or wallet' },
      { key: 'customerId', label: 'Customer ID', placeholder: 'Customer or profile identifier' },
      {
        key: 'loginType',
        label: 'Login Type',
        options: ['Web / Internet Banking', 'Mobile App', 'Trading / Investment', 'UPI / Wallet'],
      },
      { key: 'transactionPin', label: 'Transaction / UPI PIN', type: 'secret', placeholder: 'Optional' },
      { key: 'securityAnswer', label: 'Security Answer', type: 'secret', fullWidth: true },
    ],
  },
  {
    id: 'government_legal',
    label: 'Government & Legal',
    shortLabel: 'Government',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    cardBorderClass: 'border-amber-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/35',
    icon: Building2,
    iconClass: 'border-amber-400/30 bg-amber-500/15 text-amber-300',
    fields: [
      { key: 'department', label: 'Department / Service', placeholder: 'Income Tax / EPFO / DigiLocker' },
      { key: 'referenceId', label: 'Reference ID', placeholder: 'Registration or service reference' },
      { key: 'securityAnswer', label: 'Security Answer', type: 'secret', fullWidth: true },
    ],
  },
  {
    id: 'shopping_delivery',
    label: 'Shopping & Delivery',
    shortLabel: 'Shopping',
    badgeClass: 'border-orange-400/40 bg-orange-500/15 text-orange-200',
    cardBorderClass: 'border-orange-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950/40',
    icon: ShoppingBag,
    iconClass: 'border-orange-400/30 bg-orange-500/15 text-orange-300',
    fields: [
      { key: 'membershipId', label: 'Membership / Account ID', placeholder: 'Optional account identifier' },
      { key: 'deliveryProfile', label: 'Delivery Profile', placeholder: 'Home / Work / Family' },
    ],
  },
  {
    id: 'travel_entertainment',
    label: 'Travel & Entertainment',
    shortLabel: 'Travel',
    badgeClass: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
    cardBorderClass: 'border-indigo-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/40',
    icon: Plane,
    iconClass: 'border-indigo-400/30 bg-indigo-500/15 text-indigo-300',
    fields: [
      { key: 'loyaltyId', label: 'Membership / Loyalty ID', placeholder: 'Frequent flyer or account ID' },
      { key: 'bookingEmail', label: 'Booking / Profile Email', type: 'email' },
    ],
  },
  {
    id: 'utilities_others',
    label: 'Utilities & Others',
    shortLabel: 'Other',
    badgeClass: 'border-slate-600/70 bg-slate-800/80 text-slate-300',
    cardBorderClass: 'border-slate-700',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800/50',
    icon: Shapes,
    iconClass: 'border-slate-600/40 bg-slate-700/40 text-slate-300',
    fields: [],
  },
];

export function getPasswordCategoryConfig(
  category?: PasswordCategory,
): PasswordCategoryConfig {
  return PASSWORD_CATEGORIES.find((item) => item.id === category) ??
    PASSWORD_CATEGORIES[PASSWORD_CATEGORIES.length - 1];
}
