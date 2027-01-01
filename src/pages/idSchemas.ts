import type { IdCategory } from '../types/vault.ts';

export interface IdFieldConfig {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'date' | 'secret';
  sensitive?: boolean;
  fullWidth?: boolean;
}

export interface IdCategoryConfig {
  id: IdCategory;
  label: string;
  shortLabel: string;
  /** Pre-filled as the entry's name until the user types their own; '' for none. */
  defaultName: string;
  cardBorderClass: string;
  cardBgClass: string;
  badgeClass: string;
  serviceNameLabel: string;
  serviceNamePlaceholder: string;
  idNumberLabel: string;
  idNumberPlaceholder: string;
  showIssueDate: boolean;
  issueDateLabel: string;
  showExpiryDate: boolean;
  expiryDateLabel: string;
  fields: IdFieldConfig[];
}

export const ID_CATEGORIES: IdCategoryConfig[] = [
  {
    id: 'credit_card',
    label: 'Credit / Debit Card',
    shortLabel: 'Card',
    defaultName: 'My Card',
    cardBorderClass: 'border-indigo-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/50',
    badgeClass: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
    serviceNameLabel: 'Bank & Card Name *',
    serviceNamePlaceholder: 'e.g. Axis Bank Cashback, ICICI Amazon Pay',
    idNumberLabel: 'Card Number *',
    idNumberPlaceholder: '16-digit card number',
    showIssueDate: false,
    issueDateLabel: 'Issue Date',
    showExpiryDate: true,
    expiryDateLabel: 'Valid Thru / Expiry',
    fields: [
      { key: 'network', label: 'Network / Variant', placeholder: 'Visa / Mastercard / RuPay / Amex' },
      { key: 'holderName', label: 'Cardholder Name', placeholder: 'Name printed on card' },
      { key: 'cvv', label: 'CVV / Security Code', placeholder: '3 or 4 digits', type: 'secret', sensitive: true },
      { key: 'pin', label: 'Card PIN (optional)', placeholder: '4 or 6 digits', type: 'secret', sensitive: true },
      { key: 'customerCare', label: 'Customer Care / Helpline', placeholder: 'e.g. 1800 419 0065', fullWidth: true },
    ],
  },
  {
    id: 'metro_card',
    label: 'Metro / Transit Card',
    shortLabel: 'Metro',
    defaultName: 'My Metro Card',
    cardBorderClass: 'border-cyan-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/40',
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
    serviceNameLabel: 'Transit / Card Name *',
    serviceNamePlaceholder: 'e.g. Namma Metro RBL NCMC',
    idNumberLabel: 'Card Number *',
    idNumberPlaceholder: 'Prepaid / NCMC card number',
    showIssueDate: false,
    issueDateLabel: 'Issue Date',
    showExpiryDate: true,
    expiryDateLabel: 'Valid Thru',
    fields: [
      { key: 'kitNo', label: 'Kit No. / Serial', placeholder: 'e.g. MTS000520339', type: 'secret', sensitive: true },
      { key: 'cvv', label: 'CVV (if NCMC)', placeholder: '3 digits', type: 'secret', sensitive: true },
      { key: 'helpline', label: 'Helpdesk / Issuer', placeholder: 'e.g. RBL Bank · 022-71209091', fullWidth: true },
    ],
  },
  {
    id: 'aadhaar',
    label: 'Aadhaar Card',
    shortLabel: 'Aadhaar',
    defaultName: 'My Aadhaar Card',
    cardBorderClass: 'border-amber-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/35',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    serviceNameLabel: 'Card Label / Holder *',
    serviceNamePlaceholder: 'e.g. Aadhaar — Raj Kumar Pandit',
    idNumberLabel: 'Aadhaar Number *',
    idNumberPlaceholder: '12-digit Aadhaar number',
    showIssueDate: true,
    issueDateLabel: 'Issue Date',
    showExpiryDate: false,
    expiryDateLabel: 'Expiry Date',
    fields: [
      { key: 'fullName', label: 'Full Name', placeholder: 'As printed on Aadhaar' },
      { key: 'dob', label: 'Date of Birth', type: 'date' },
      { key: 'gender', label: 'Gender', placeholder: 'Male / Female / Other' },
      { key: 'address', label: 'Address', placeholder: 'Registered address', fullWidth: true },
    ],
  },
  {
    id: 'pan',
    label: 'PAN Card',
    shortLabel: 'PAN',
    defaultName: 'My PAN Card',
    cardBorderClass: 'border-sky-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/45',
    badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    serviceNameLabel: 'Card Label / Holder *',
    serviceNamePlaceholder: 'e.g. PAN — Raj Kumar Pandit',
    idNumberLabel: 'PAN Number *',
    idNumberPlaceholder: '10-char alphanumeric (e.g. ABCDE1234F)',
    showIssueDate: true,
    issueDateLabel: 'Issue Date',
    showExpiryDate: false,
    expiryDateLabel: 'Expiry Date',
    fields: [
      { key: 'fullName', label: 'Full Name', placeholder: 'As printed on PAN' },
      { key: 'fathersName', label: "Father's Name", placeholder: "Father's full name" },
      { key: 'dob', label: 'Date of Birth', type: 'date' },
    ],
  },
  {
    id: 'passport',
    label: 'Passport',
    shortLabel: 'Passport',
    defaultName: 'My Passport',
    cardBorderClass: 'border-blue-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/45',
    badgeClass: 'border-blue-400/40 bg-blue-500/15 text-blue-200',
    serviceNameLabel: 'Passport Label / Country *',
    serviceNamePlaceholder: 'e.g. Indian Passport — Raj Kumar',
    idNumberLabel: 'Passport Number *',
    idNumberPlaceholder: 'Passport No.',
    showIssueDate: true,
    issueDateLabel: 'Date of Issue',
    showExpiryDate: true,
    expiryDateLabel: 'Date of Expiry',
    fields: [
      { key: 'countryCode', label: 'Country Code', placeholder: 'e.g. IND, CAN, USA' },
      { key: 'fullName', label: 'Given Name & Surname', placeholder: 'As in passport' },
      { key: 'dob', label: 'Date of Birth', type: 'date' },
      { key: 'placeOfBirth', label: 'Place of Birth', placeholder: 'City, State' },
      { key: 'placeOfIssue', label: 'Place of Issue', placeholder: 'Issuing city/office' },
    ],
  },
  {
    id: 'driving_licence',
    label: 'Driving Licence',
    shortLabel: 'DL',
    defaultName: 'My Driving Licence',
    cardBorderClass: 'border-yellow-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-yellow-950/30',
    badgeClass: 'border-yellow-400/40 bg-yellow-500/15 text-yellow-200',
    serviceNameLabel: 'Licence Label / State *',
    serviceNamePlaceholder: 'e.g. Karnataka DL (KA59)',
    idNumberLabel: 'DL Number *',
    idNumberPlaceholder: 'e.g. KA59 20210007725',
    showIssueDate: true,
    issueDateLabel: 'Date of Issue (DOI)',
    showExpiryDate: true,
    expiryDateLabel: 'Valid Till',
    fields: [
      { key: 'fullName', label: 'Holder Name', placeholder: 'Full name on DL' },
      { key: 'dob', label: 'Date of Birth', type: 'date' },
      { key: 'bloodGroup', label: 'Blood Group', placeholder: 'e.g. B+' },
      { key: 'vehicleClass', label: 'Vehicle Class (COV)', placeholder: 'e.g. LMV, MCWG' },
      { key: 'authority', label: 'Licensing Authority / RTO', placeholder: 'e.g. Chandapura-KA59' },
      { key: 'address', label: 'Address', placeholder: 'Registered address', fullWidth: true },
    ],
  },
  {
    id: 'vehicle_rc',
    label: 'Vehicle Registration (RC)',
    shortLabel: 'RC',
    defaultName: 'My Vehicle RC',
    cardBorderClass: 'border-teal-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/40',
    badgeClass: 'border-teal-400/40 bg-teal-500/15 text-teal-200',
    serviceNameLabel: 'Vehicle Name / Label *',
    serviceNamePlaceholder: 'e.g. Family Scooter (KA01AB1234)',
    idNumberLabel: 'Registration Number *',
    idNumberPlaceholder: 'e.g. KA01AB1234',
    showIssueDate: true,
    issueDateLabel: 'Registration Date',
    showExpiryDate: true,
    expiryDateLabel: 'Reg / FC Valid Upto',
    fields: [
      { key: 'ownerName', label: 'Owner Name', placeholder: 'Registered owner' },
      { key: 'model', label: 'Maker & Model', placeholder: 'e.g. Hero Destini 125 VX' },
      { key: 'chassisNo', label: 'Chassis No.', placeholder: 'VIN / Chassis number', type: 'secret', sensitive: true },
      { key: 'engineNo', label: 'Engine No.', placeholder: 'Engine number', type: 'secret', sensitive: true },
      { key: 'fuelColour', label: 'Fuel & Colour', placeholder: 'e.g. Petrol · Pearl Black' },
      { key: 'authority', label: 'Registering Authority', placeholder: 'e.g. Chandapura RTO' },
    ],
  },
  {
    id: 'health_card',
    label: 'Health Card',
    shortLabel: 'Health',
    defaultName: 'My Health Card',
    cardBorderClass: 'border-emerald-500/35',
    cardBgClass: 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    serviceNameLabel: 'Health Card / Provider *',
    serviceNamePlaceholder: 'e.g. Ontario Health Card',
    idNumberLabel: 'Health Card Number *',
    idNumberPlaceholder: 'e.g. 3503-710-349-NR',
    showIssueDate: true,
    issueDateLabel: 'Issue Date',
    showExpiryDate: true,
    expiryDateLabel: 'Expiry Date',
    fields: [
      { key: 'holderName', label: 'Holder Name', placeholder: 'Full name on card' },
      { key: 'dob', label: 'Date of Birth', type: 'date' },
      { key: 'versionCode', label: 'Version / Plan Code', placeholder: 'e.g. NR' },
    ],
  },
  {
    id: 'others',
    label: 'Others',
    shortLabel: 'Other',
    defaultName: '',
    cardBorderClass: 'border-slate-800',
    cardBgClass: 'bg-slate-900/70',
    badgeClass: 'border-slate-700 bg-slate-800/80 text-slate-300',
    serviceNameLabel: 'Service Name *',
    serviceNamePlaceholder: 'e.g. Bank Account, Insurance Policy, Library Card',
    idNumberLabel: 'ID Number *',
    idNumberPlaceholder: 'Account or ID number',
    showIssueDate: true,
    issueDateLabel: 'Issue Date',
    showExpiryDate: true,
    expiryDateLabel: 'Expiry Date',
    fields: [],
  },
];

export function getIdCategoryConfig(category?: IdCategory): IdCategoryConfig {
  return ID_CATEGORIES.find((c) => c.id === category) ?? ID_CATEGORIES[ID_CATEGORIES.length - 1];
}
