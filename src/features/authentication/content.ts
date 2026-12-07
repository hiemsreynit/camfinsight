import { fill } from "@/lib/fill";

export { fill };

export type Text = { title: string; body?: string };

export const serverMessages = {
  EMAIL_ALREADY_REGISTERED: { title: "An account with this email already exists." },
  ACCOUNT_CREATED: { title: "Account created. Check your email for the verification code." },
  EMAIL_NOT_VERIFIED: { title: "Verify your email first" },
  ACCOUNT_NOT_ACTIVATED: { title: "Activate your account from the link in your invitation email" },
  INVALID_CREDENTIALS: { title: "Email or password is incorrect", body: "Check both and try again." },
  SIGN_IN_LOCKED: { title: "Too many attempts, try again in 15 minutes" },
  ACCOUNT_DEACTIVATED: { title: "Your account has been deactivated" },
  SESSION_EXPIRED: { title: "Your session has expired. Please sign in again." },
  GOOGLE_ACCOUNT_NOT_LINKED: {
    title: "This Google account is not linked",
    body: "Sign in with your email and password, then link Google in Profile → Account security.",
  },
  GOOGLE_SIGN_IN_FAILED: { title: "Google sign-in didn't work. Please try again." },
  EMAIL_VERIFIED: { title: "Email verified", body: "Your account is ready. Sign in to set up your business." },
  OTP_INCORRECT: { title: "That code is not correct. Check it and try again." },
  OTP_EXPIRED: { title: "This code has expired. Send a new code to continue." },
  EMAIL_ALREADY_VERIFIED: { title: "Your email is already verified. Sign in to continue." },
  OTP_RESEND_COOLDOWN: { title: "Please wait {seconds} seconds before asking for a new code." },
  RESET_CODE_SENT: { title: "If an account uses {email}, we sent a 6-digit code to it." },
  RESET_CODE_INVALID: { title: "This code is wrong or has expired." },
  PASSWORD_UPDATED: { title: "Password updated", body: "Sign in with your new password." },
  INVITATION_NOT_FOUND: { title: "Invalid activation link" },
  INVITATION_ALREADY_ACCEPTED: { title: "Account already activated" },
  INVITATION_EXPIRED: {
    title: "This invitation has expired",
    body: "This invitation link is no longer valid. Ask your Business Owner to resend the invitation.",
  },
  ACCOUNT_VERIFIED: {
    title: "Your account is verified",
    body: "Sign in with the temporary password from your invitation email. You will set your own password next.",
  },
  CURRENT_PASSWORD_INCORRECT: { title: "Your current password is incorrect." },
  PASSWORD_SAME_AS_CURRENT: { title: "Your new password must be different from your current password." },
  BUSINESS_ALREADY_SET_UP: { title: "Your business is already set up." },
  BUSINESS_EMAIL_ALREADY_REGISTERED: { title: "This business email is already registered." },
  INVALID_LOGO_FILE: { title: "Upload a PNG, JPEG or WebP image." },
  PASSWORD_CHANGE_LOCKED: { title: "Too many attempts, try again in 15 minutes" },
  LOGO_TOO_LARGE: { title: "The logo must be 5 MB or smaller." },
  NETWORK_ERROR: { title: "We couldn't reach the sign-in service. Check your connection and try again." },
  INTERNAL_ERROR: { title: "Something went wrong on our side. Please try again later." },
  CODE_RESENT: { title: "If this email still needs verifying, a new code is on its way." },
  ACCOUNT_CREATED_NO_MAIL: { title: "Account created, but we couldn't send the code. Use Resend." },
  CODE_NOT_SENT: { title: "We couldn't send the code. Try again in a moment." },
  BUSINESS_DELETION_SCHEDULED: { title: "Your business is scheduled for deletion on {date}. Sign in before then to restore it." },
  DEMO_READ_ONLY: { title: "Not available in the demo", body: "Sign in with one of the demo accounts on the sign-in page." },
} as const satisfies Record<string, Text>;

export type MessageCode = keyof typeof serverMessages;

/** The text of a server answer, with its placeholders filled. */
export function message(code: MessageCode, values: Record<string, string | number> = {}): Text {
  const text: Text = serverMessages[code];
  return { title: fill(text.title, values), body: text.body && fill(text.body, values) };
}

// ---- Page chrome ------------------------------------------------------------------------------
export const product = {
  name: "CamFinSight",
  homeLabel: "CamFinSight, home",
};

export const themeLabels = { toDark: "Switch to dark theme", toLight: "Switch to light theme" };

export const pageTitles = {
  signIn: "Sign in · CamFinSight",
  signUp: "Create account · CamFinSight",
  verifyEmail: "Verify email · CamFinSight",
  forgotPassword: "Forgot password · CamFinSight",
  changePassword: "Set your password · CamFinSight",
  acceptInvitation: "Activate account · CamFinSight",
  businessSetup: "Business setup · CamFinSight",
};

export const leftPanel = {
  signIn: {
    heading: "Know where your money is going, in every branch.",
    body: "Track sales, bills, bank statements and cash flow in one place, with AI insights that turn your numbers into clear next steps.",
  },
  signUp: {
    heading: "Set up your business finances in minutes.",
    body: "Create an owner account, add your business and your main branch, then invite your Branch Managers.",
  },
  recovery: {
    heading: "Locked out? You will be back in a minute.",
    body: "Track sales, bills, bank statements and cash flow in one place, with AI insights that turn your numbers into clear next steps.",
  },
};

export const fieldErrors = {
  required: "This field is required.",
  maxLength: "Use at most {max} characters.",
  email: "Enter a valid email address.",
  code: "Enter the 6-digit code.",
  passwordPolicy:
    "Use 8 to 64 characters with at least one uppercase letter, one lowercase letter, one number and one special character.",
  containsIdentity: "Your password must not contain your email or name.",
  mismatch: "Passwords do not match.",
};

export const passwordsMatch = "Passwords match.";

export const passwordField = {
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

// ---- Fields several screens share ---------------------------------------------------------------
export const labels = {
  email: "Email",
  emailPlaceholder: "you@gmail.com",
  password: "Password",
  confirmPassword: "Confirm password",
  newPassword: "New password",
  optional: "Optional",
};

export const codeBoxes = {
  groupLabel: "Verification code",
  box: "Digit {n} of 6",
  didNotGetIt: "Did not get it?",
  resend: "Resend code",
  resendIn: "Resend code in {seconds}s",
  sendNew: "Send a new code",
  sendNewIn: "Send a new code in {seconds}s",
};

export const backToSignIn = "Back to sign in";
export const goToSignIn = "Go to sign in";

// ---- /sign-in ------------------------------------------------------------------------------------------------
export const signIn = {
  heading: "Welcome back",
  subheading: "Sign in to manage your business finances.",
  divider: "or sign in with email",
  passwordPlaceholder: "Enter your password",
  forgotPassword: "Forgot password?",
  submit: "Sign in",
  submitting: "Signing in…",
  newHere: "New to CamFinSight?",
  createAccount: "Create a business account",
  managerNote: "Branch Manager? Use the invitation link in your email.",
};

// ---- Demo mode (DEMO_MODE=1) -------------------------------------------------------------------------------------
export const demo = {
  heading: "Explore the live demo",
  body: "Sample data for a fictional mini-mart chain with three branches. Your changes stay in your own session.",
  owner: "Explore as Business Owner",
  ownerHint: "All branches, settings and integrations",
  manager: "Explore as Branch Manager",
  managerHint: "One branch (Kampot) only",
  signingIn: "Opening the demo…",
  credentials: "Or sign in below with {email} and the password {password}.",
  divider: "or sign in with a demo email",
  signUpTitle: "Sign-up is turned off in the demo",
  signUpBody: "Open the sign-in page and pick a demo account to explore CamFinSight with sample data.",
  signUpAction: "Go to the demo sign-in",
};

export const google = {
  button: "Continue with Google",
  heading: "Signing you in with Google…",
  checking: "Checking {email} and loading {business_name}.",
  note: "Only a Google account linked in your profile can sign in.",
};



// ---- /sign-up -----------------------------------------------------------------------------------------------
export const signUp = {
  heading: "Create your account",
  subheading: "For Business Owners. Branch Managers join by invitation.",
  userName: "Full name",
  userNamePlaceholder: "e.g. Sokha Chan",
  passwordPlaceholder: "Create a password",
  confirmPasswordPlaceholder: "Repeat the password",
  submit: "Create account",
  haveAccount: "Already have an account?",
  signInLink: "Sign in",
  signInInstead: "Sign in instead",
};

// ---- /verify-email -------------------------------------------------------------------------------
export const verifyEmail = {
  back: "Back to sign up",
  heading: "Verify your email",
  subheading: "Enter the verification code we sent to {email}.",
  subheadingEmpty: "Enter your email and the verification code we sent to it.",
  submit: "Verify and continue",
};

// ---- /forgot-password ----------------------------------------------------------------------------------
export const forgotPassword = {
  heading: "Forgot your password?",
  subheading: "Enter the email you sign in with. We will send a 6-digit verification code.",
  submit: "Send verification code",
  googleNote: 'Linked a Google account? You can also use "Continue with Google" on the sign-in page.',
  differentEmail: "Use a different email",
  codeHeading: "Enter verification code",
  verifyCode: "Verify code",
  passwordHeading: "Set a new password",
  passwordSubheading: "Choose a new password for {email}.",
  confirmPassword: "Confirm new password",
  updatePassword: "Update password",
};

// ---- /accept-invitation/[token] ---------------------------------------------------------------------
export const acceptInvitation = {
  heading: "Activate your account",
  body: "You're invited to manage a branch on CamFinSight. Activate your account, then sign in with the temporary password from your invitation email.",
  activate: "Activate account",
  activating: "Activating…",
  note: "Branch Managers cannot create their own account. Access always starts with an invitation.",
  notValid: "This activation link is not valid. Check that you opened the latest invitation email.",
  alreadyActive: "Your account is already active. Sign in to continue.",
};

// ---- /change-password -------------------------------------------------------------------------------
export const changePassword = {
  badge: "{branch_name} · Branch Manager",
  heading: "Set your password to get started",
  subheading: "You signed in with the temporary password from your invitation email. Choose your own password to continue.",
  temporaryPassword: "Temporary password",
  temporaryHint: "From your invitation email.",
  confirmPassword: "Confirm password",
  submit: "Set password and open my branch",
  signOut: "Sign out",
};

// ---- /business-setup ---------------------------------------------------------------------------------
export const businessSetup = {
  heading: "Tell us about your business",
  subheading: "You can update these details later in Profile & Business.",
  step: "Step {n} of 2",
  branchHeading: "Set up your main branch",
  continue: "Continue",
  back: "Back",
  businessName: "Business name",
  businessEmail: "Business email",
  phoneNumber: "Phone number",
  country: "Country",
  exchangeRate: "Exchange rate (KHR per USD)",
  rateError: "Enter a whole number from 1 to 100,000.",
  address: "Address",
  branchName: "Branch name",
  branchHint: "This is your first branch. You can rename it later in Branch Management.",
  branchAddress: "Branch address",
  contactInformation: "Contact information",
  logo: "Logo",
  upload: "Upload logo",
  replace: "Replace",
  remove: "Remove",
  logoHint: "PNG, JPEG or WebP, up to 5 MB.",
  logoPreview: "Logo preview",
  requiredNote: "All fields are required unless marked optional.",
  placeholders: {
    businessName: "e.g. Sokha Mini Mart",
    businessEmail: "hello@yourshop.com",
    phoneNumber: "e.g. 012 345 678",
    country: "e.g. Cambodia",
    exchangeRate: "e.g. 4100",
    address: "Street, sangkat, khan, city",
    branchName: "e.g. Main Branch",
    branchAddress: "Street, sangkat, khan, city",
    contactInformation: "Phone number or email",
  },
  submit: "Go to dashboard",
  createdTitle: "Business created",
  createdText: "{business_name} and {branch_name} are set up.",
  ownerRole: "Business Owner",
  signOut: "Sign out",
};

/** Toasts of the authentication screens: a title and one short line, `{email}` where the address helps */
export const toasts = {
  signedIn: { title: "Signed in", text: "Welcome back." },
  signedOut: { title: "Signed out", text: "You have been signed out." },
  accountCreated: { title: "Account created", text: "We sent a verification code to {email}." },
  accountCreatedNoMail: { title: "Account created", text: "We couldn't send the verification code. Use Resend on the next screen." },
  emailVerified: { title: "Email verified", text: "Thanks for confirming your address." },
  codeSent: { title: "Code sent", text: "A new verification code is on its way to {email}." },
  resetCodeSent: { title: "Reset code sent", text: "Check {email} for the code." },
  passwordUpdated: { title: "Password updated", text: "Your new password is active." },
  passwordChanged: { title: "Password changed", text: "Your password has been updated." },
  accountActivated: { title: "Account activated", text: "You can now sign in." },
};

export const managerRole = "Branch Manager";
