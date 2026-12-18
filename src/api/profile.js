import { updateProfile } from "firebase/auth";
import { auth } from "../firebase";

// Saves the display name on the Firebase account. Returns the cleaned name.
export const saveDisplayName = async (name) => {
  const clean = (name || "").trim();
  if (clean.length < 2) throw new Error("Please enter your name (at least 2 characters).");
  if (!auth.currentUser) throw new Error("You're signed out.");
  await updateProfile(auth.currentUser, { displayName: clean });
  return clean;
};
