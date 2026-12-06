// Password reset completion using a one-time reset code.

import { redeemStudentCode } from "../../lib/auth-redeem.js";

export async function onRequestPost(context) {
  return redeemStudentCode(context, {
    attemptKind: "reset",
    kinds: ["reset", "activate"],
    missingError: "Enter your email, reset code, and new password.",
    genericError: "That email and reset code do not match or have expired.",
    successMessage: "Password updated. You are signed in.",
    failureMessage: "Could not reset the password. Please try again.",
  });
}
