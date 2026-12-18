import { createContext, useContext } from "react";

/** Whether a signed-in session exists; provided by the root route once the session has loaded. */
export const AuthedContext = createContext(false);

export function useAuthed(): boolean {
  return useContext(AuthedContext);
}
