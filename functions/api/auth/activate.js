// Account activation with a one-time code issued by the desk or receipt email.

import { redeemStudentCode } from "../../lib/auth-redeem.js";

export async function onRequestPost(context) {
  return redeemStudentCode(context, {
    attemptKind: "activation",
    kinds: ["activate", "reset"],
    missingError: "Enter your email, activation code, and new password.",
    genericError: "That email and code do not match an account waiting to be activated.",
    successMessage: "Account activated. You are signed in.",
    failureMessage: "Could not activate the account. Please try again.",
  });
}
