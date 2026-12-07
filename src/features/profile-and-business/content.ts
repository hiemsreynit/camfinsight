import { fill } from "@/lib/fill";

export { fill };

// ---- Page titles ----------------------------------------------------------------------
export const pageTitles = {
  profile: "My profile · CamFinSight",
  security: "Account security · CamFinSight",
  business: "Business profile · CamFinSight",
  invoiceTemplate: "Invoice template · CamFinSight",
  accept: "Ownership transfer · CamFinSight",
  restore: "Restore your business · CamFinSight",
};

export const frame = {
  title: "Settings",
  subtitleOwner: "Your profile, your preferences and {business_name}'s business settings.",
  subtitleManager: "Your profile and preferences.",
};

export const menu = {
  account: "My account",
  business: "Business",
  profile: "Profile",
  security: "Account security",
  notifications: "Notifications",
  businessItem: "Business",
  integrations: "Integrations",
  invoiceTemplate: "Invoice template",
};

export const templatePage = {
  title: "Invoice template",
  subtitle: "Pick how your invoices look. Your logo and business details are filled in for you, and every invoice you create or open uses this template.",
  classic: { name: "Classic", text: "A clean white page with a thin colour bar. Easy to read and easy to print." },
  modern: { name: "Modern", text: "A bold colour header with your logo, soft panels and a highlighted total." },
  selected: "Selected",
  choose: "Use this template",
  chosen: { title: "Template changed", text: "{name} is now used for your invoices." },
  group: "Invoice templates",
  note: "The template is saved for your whole business: the PDF you export and the one emailed to your customer use it too. Your logo comes from Business profile.",
  sampleCustomer: "Sample customer",
  sampleLines: ["Wholesale rice 50 kg", "Cooking oil 5 L"],
};

// ---- Shared words ----------------------------------------------------------------------------------------
export const words = {
  cancel: "Cancel",
  save: "Save changes",
  roleOwner: "Business Owner", // Screen notes, Profile
  roleManager: "Branch Manager", // Screen notes, Profile
  allBranches: "All branches",
  english: "English", // users.language
  khmer: "Khmer", // users.language
};

export const loadError = {
  text: "We couldn't load this page.",
  tryAgain: "Try again",
};

// ---- Messages of `specs/authentication` the screens answer with ---------------------------------------------
export const authMessages = {
  OTP_INCORRECT: "That code is not correct. Check it and try again.",
  OTP_EXPIRED: "This code has expired. Send a new code to continue.",
  OTP_RESEND_COOLDOWN: "Please wait {seconds} seconds before asking for a new code.",
  CURRENT_PASSWORD_INCORRECT: "Your current password is incorrect.",
  PASSWORD_SAME_AS_CURRENT: "Your new password must be different from your current password.",
  GOOGLE_ACCOUNT_ALREADY_LINKED: "This Google account is already linked to another CamFinSight account",
  GOOGLE_LINKED: "Google account linked. You can now sign in with Google.",
  INVALID_LOGO_FILE: "Upload a PNG, JPEG or WebP image.",
  PASSWORD_CHANGE_LOCKED: "Too many attempts, try again in 15 minutes",
  LOGO_TOO_LARGE: "The logo must be 5 MB or smaller.",
  INTERNAL_ERROR: "Something went wrong on our side. Please try again later.",
  CODE_NOT_SENT: "We couldn't send the code. Try again in a moment.",
} as const;

export const fieldErrors = {
  required: "This field is required.",
  passwordPolicy: "Use 8 to 64 characters with at least one uppercase letter, one lowercase letter, one number and one special character.",
  containsIdentity: "Your password must not contain your email or name.",
  mismatch: "Passwords do not match.",
  code: "Enter the 6-digit code.",
  userName: "Enter your full name.",
  email: "Enter a valid email.",
  businessName: "Enter the business name.",
};

export const passwordsMatch = "Passwords match.";

export const passwordTexts = {
  show: "Show password",
  hide: "Hide password",
  rulesHeading: "Password rules",
  rules: {
    length: "8 to 64 characters",
    upper: "One uppercase letter",
    lower: "One lowercase letter",
    number: "One number",
    special: "One special character",
    identity: "Doesn't contain your email or name",
    identityEmailOnly: "Doesn't contain your email",
  },
};

export const codeBoxes = {
  groupLabel: "Verification code",
  box: "Digit {n} of 6",
  resend: "Resend code",
  resendIn: "Resend code in {seconds}s",
};

export const profileView = {
  heading: "My profile",
  subtitle: "How you appear to your team and on records you create.",
  edit: "Edit profile",
  fullName: "Full name",
  email: "Email",
  role: "Role",
  language: "Language",
  access: "Access",
  assignedBranch: "Assigned branch",
  changeEmail: "Change email",
  pictureAlt: "Your profile picture",
};

export const profileEdit = {
  heading: "Edit profile",
  photo: "Photo",
  details: "Personal details",
  noPhoto: "No photo yet: your initials are used.",
  upload: "Upload photo",
  replace: "Replace photo",
  remove: "Remove photo",
  preview: "Preview of the new photo",
};

export const pictureErrors = {
  INVALID_PROFILE_PICTURE_FILE: "Upload the picture as a JPG or PNG image.",
  PROFILE_PICTURE_TOO_LARGE: "The picture must be 2 MB or smaller.",
};

export const toasts = {
  profileUpdated: "Profile updated",
  emailUpdated: "Email updated.",
  passwordChanged: "Password changed",
  googleLinked: authMessages.GOOGLE_LINKED,
  googleUnlinked: "Google account unlinked.",
  telegramConnected: "Telegram connected.",
  telegramUnlinked: "Telegram unlinked.",
  transferStarted: "Ownership transfer started.",
  transferCancelled: "Ownership transfer cancelled.",
  businessSaved: "Business settings saved",
};

export const changeEmail = {
  title: "Change email",
  text: "We'll send a 6-digit code to your new email.",
  newEmail: "New email",
  password: "Your password",
  send: "Send code",
  codeTitle: "Enter the code",
  codeText: "We sent a 6-digit code to {new_email}.",
  verify: "Verify and change",
  sameAsCurrent: "Enter an email that's different from your current one.",
  alreadyRegistered: "This email is already registered",
};

export const security = {
  heading: "Account security",
  changePasswordTitle: "Change password",
  currentPassword: "Current password",
  newPassword: "New password",
  confirmPassword: "Confirm new password",
  cancel: "Cancel",
  submit: "Change password",
};

export const google = {
  title: "Google",
  linked: "Linked",
  notLinked: "Not linked",
  text: "Used for “Continue with Google”.",
  link: "Link",
  unlink: "Unlink",
  confirmTitle: "Unlink your Google account?",
  confirmText:
    "You will no longer be able to use “Continue with Google”. You can still sign in with {email} and your password, and you can link Google again later.",
  keep: "Keep linked",
  confirm: "Unlink Google",
};

export const telegram = {
  title: "Telegram",
  connected: "Connected",
  notConnected: "Not connected",
  link: "Link",
  unlink: "Unlink",
  dialogTitle: "Link your Telegram",
  step1: "1. Open the CamFinSight bot in a private chat on Telegram.",
  step2: "2. Send this one-time code: {code}",
  note: "Only private chats are supported. The code expires at {time}.",
  cancel: "Cancel",
  done: "Done",
};

export const deleteBlock = {
  title: "Delete account",
  text: "Deleting your account closes {business_name} in CamFinSight for everyone.",
  button: "Delete account",
  pending: "Transfer pending to {manager}",
  cancelTransfer: "Cancel transfer",
};

export const deleteChoice = {
  title: "Delete your account", // Screen notes, Delete dialog
  text: "Someone else is still in this business.",
  transfer: "Transfer ownership",
  removeAll: "Remove all managers",
  cancel: "Cancel", // Screen notes, Delete dialog
  continue: "Continue", // Screen notes, Delete dialog
};

export const deleteForm = {
  title: "Delete {business_name}?",
  text: "The business closes and its integrations are disconnected. You can restore it until {restorable_until}; after that it closes permanently.",
  loseAccess: "These people lose access:",
  removeMany: "Remove these {count} people",
  removeOne: "Remove this person",
  name: "Type “{business_name}”",
  password: "Your password",
  keep: "Keep my account",
  confirm: "Delete and close business",
  nameMismatch: "The business name doesn't match. Type it exactly as shown.",
  noBranch: "No branch",
};

export const transfer = {
  title: "Transfer ownership",
  choose: "Choose a manager",
  password: "Your password",
  notEligible: "Not eligible yet",
  cancel: "Cancel",
  start: "Start transfer",
  notEligibleError: "This manager can't receive ownership yet. They must be active and have finished setting up their account.",
  emailFailed: "The email couldn't be sent. Try again.",
  noManagers: "Nobody to choose yet.",
};

export const accept = {
  heading: "Ownership transfer",
  text: "{owner} wants to make you the owner of {business}.",
  password: "Your password",
  accept: "Accept",
  decline: "Decline",
  notAddressed: "This transfer isn't addressed to you.",
  notValid: "This transfer link is no longer valid.",
  goToSettings: "Go to Settings", // Screen notes, Accept page
  banner: "Check the business contact email in Business settings: it may still be the previous owner's.",
  dismiss: "Dismiss",
};

export const businessView = {
  heading: "Business profile",
  subtitle: "View and update your business details.",
  edit: "Edit business profile",
  name: "Business name",
  country: "Country",
  address: "Address",
  phone: "Phone",
  email: "Email",
  exchangeRate: "Exchange rate",
  since: "Using CamFinSight since",
  rate: "{exchange_rate} KHR per USD",
  notSet: "Not set",
  logoAlt: "Business logo",
};

export const businessEdit = {
  heading: "Edit business profile",
  logo: "Logo",
  details: "Business details",
  contact: "Contact details",
  noLogo: "Optional. No logo yet: the initials are used.",
  upload: "Upload logo",
  replace: "Replace logo",
  rateHint: "KHR per 1 USD",
  rateError: "Enter a whole number from 1 to 100,000.",
  emailTaken: "This business email is already registered.",
  preview: "Preview of the new logo",
};

export const rateConfirm = {
  title: "New rate applies to new records only. Existing records keep their saved rate.",
  cancel: "Cancel",
  save: "Save changes",
};

export const restore = {
  heading: "Restore your business",
  text: "Your business will be closed permanently on {date}",
  restore: "Restore business",
  signOut: "Sign out",
  notDeleted: "Your business isn't scheduled for deletion.",
  periodEnded: "The 30 days to restore your business have passed.",
};

export const deletionNotice = "Your business is scheduled for deletion on {date}. Sign in before then to restore it.";

// ---- Names of controls without a visible text -------------------------------------------------------------------
export const labels = {
  close: "Close",
  settingsMenu: "Settings", // the side menu's landmark
  rowOf: "Actions for {name}",
};
