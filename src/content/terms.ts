/** Bump `TERMS_VERSION` whenever the wording below changes. */
export const TERMS_VERSION = '2026-12-26';
export const TERMS_LAST_UPDATED = '26 December 2026';
export const CONTACT_EMAIL = 'info@passpocket.com';
export const OWNER_NAME = 'Raj Kumar Pandit';
export const FREE_PERIOD_MONTHS = 3;

export interface TermsSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export const TERMS_SECTIONS: TermsSection[] = [
  {
    title: 'Acceptance of these Terms',
    paragraphs: [
      'These Terms & Conditions ("Terms") govern your use of the PassPocket website, web app and any related mobile app (the "Service"). By creating an account or using the Service you agree to these Terms. If you do not agree, do not use the Service.',
    ],
  },
  {
    title: 'Who operates PassPocket',
    paragraphs: [
      `PassPocket is operated by ${OWNER_NAME}, an individual based in India ("we", "us"). PassPocket is not currently a registered company.`,
    ],
  },
  {
    title: 'What the Service does',
    paragraphs: [
      'PassPocket helps you store passwords, password hints and identity numbers. Your data is encrypted on your device and saved as a vault file in your own Google Drive. We do not receive or store the contents of your vault.',
    ],
  },
  {
    title: 'Eligibility',
    paragraphs: [
      'You must be at least 18 years old and legally able to enter into a contract to use the Service.',
    ],
  },
  {
    title: 'Your account',
    paragraphs: [
      'You sign in with your Google account, and your use of Google services is also subject to Google’s own terms. PassPocket asks for access only to the files it creates in your Google Drive.',
      'You are responsible for the security of your Google account and your devices, and for all activity carried out through them.',
    ],
  },
  {
    title: 'Master Key, PIN and biometrics',
    paragraphs: [
      'Your Master Key is the only key that can decrypt your vault. We do not have a copy and cannot reset or recover it. If you lose it, your data may be permanently unrecoverable.',
      'You are responsible for keeping your Master Key, device PIN and device biometric access safe. Do not store your Master Key in the same Google account that holds your vault.',
    ],
  },
  {
    title: 'Your vault file is your responsibility',
    paragraphs: [
      'It is your responsibility to safeguard the vault file created in your Google Drive. PassPocket bears no responsibility if the file is edited or deleted by you, by anyone else, or by any process, application or service.',
      'This includes loss or damage caused by manual changes, sync tools, third-party apps, storage clean-up, changes to your Google account, or unauthorised access. We recommend keeping your own backup.',
    ],
  },
  {
    title: 'Free period and fees',
    paragraphs: [
      `The Service is free for the first ${FREE_PERIOD_MONTHS} months from the date your account is created. After that, continued use may require a paid plan.`,
      'The price and payment terms will be shown to you before any payment is required. You will not be charged without your explicit consent. Your vault file remains in your Google Drive whether or not you choose a paid plan.',
    ],
  },
  {
    title: 'Acceptable use',
    paragraphs: ['You agree not to:'],
    bullets: [
      'use the Service for any unlawful purpose or to store information you have no right to hold;',
      'attempt to disrupt, attack or gain unauthorised access to the Service or other users’ accounts;',
      'copy, resell or misrepresent the Service without written permission.',
    ],
  },
  {
    title: 'Information we keep',
    paragraphs: ['To run your account we store the following in our database:'],
    bullets: [
      'your name, email address and Google profile photo link;',
      'account role and status, app version, and whether a vault has been set up;',
      'account creation and sign-in times, and the Terms version and date you accepted.',
    ],
  },
  {
    title: 'Information kept on your device and by providers',
    paragraphs: [
      'Your device may keep an encrypted copy of your vault, your app settings and, if you enable quick unlock, an encrypted copy of your Master Key.',
      'We use Google services (including Firebase and Google Drive), which may process technical data such as your IP address under their own privacy policies. We never receive your vault contents, Master Key, PIN or biometric data.',
    ],
  },
  {
    title: 'Suspension and termination',
    paragraphs: [
      'We may suspend or end access to the Service if these Terms are breached, if required by law, or to protect the Service or its users. You may stop using the Service at any time. Suspension or termination does not delete the vault file in your Google Drive.',
      'You can delete your account from within the app. This removes your account record from our database, but does not delete the vault file in your Google Drive; removing that file is up to you.',
    ],
  },
  {
    title: 'No warranty',
    paragraphs: [
      'The Service is provided "as is" and "as available". To the extent permitted by law, we give no warranty that it will be uninterrupted, error-free, completely secure, or that data will never be lost.',
    ],
  },
  {
    title: 'Limitation of liability',
    paragraphs: [
      'To the maximum extent permitted by law, we are not liable for any indirect, incidental or consequential loss, or for loss of data, profits or access to accounts. Our total liability for any claim is limited to the amount you paid us for the Service in the 12 months before the claim.',
    ],
  },
  {
    title: 'Changes to these Terms',
    paragraphs: [
      'We may update these Terms from time to time. The date at the top shows the latest version. If a change is significant we will take reasonable steps to tell you. Continuing to use the Service after a change means you accept the updated Terms.',
    ],
  },
  {
    title: 'Governing law',
    paragraphs: [
      'These Terms are governed by the laws of India, and the courts of India have jurisdiction over any dispute arising from them.',
    ],
  },
  {
    title: 'Contact',
    paragraphs: [`Questions about these Terms can be sent to ${CONTACT_EMAIL}.`],
  },
];
