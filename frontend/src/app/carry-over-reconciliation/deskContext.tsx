"use client";

/** V791 round 1 (P17): what the desk's streamed preview tells the desk around it — a batch prepared from it (the desk says so and reads
 *  its batches again, never the whole preview). The preview is a server part streamed into the desk, so it reaches the desk's state
 *  through this context. */
import { createContext, useContext } from "react";

export interface DeskActs {
  /** a batch was prepared from the preview: the desk shows the answer and reads only its batches again */
  prepared: (answer: Record<string, unknown>) => void;
}

const DeskContext = createContext<DeskActs | null>(null);

export const DeskProvider = DeskContext.Provider;

/** the desk's acts; a preview rendered outside the desk (never, today) acts on nothing */
export function useDeskActs(): DeskActs {
  return useContext(DeskContext) ?? { prepared: () => undefined };
}
