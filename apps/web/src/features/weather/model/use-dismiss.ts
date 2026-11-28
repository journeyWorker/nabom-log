import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { rainNoticesDismiss, rainNoticesList, send } from "~/shared/api/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";

/** `그대로 둘게요`: leaves a plan where it is. The line goes when the server has it, so the other devices agree. */
export const useDismissNotice = () => {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return {
    pending,
    failed,
    dismiss: async (id: string): Promise<void> => {
      if (pending) return;
      setPending(true);
      setFailed(false);
      try {
        await send(rainNoticesDismiss, { id }, uuidv7());
        await client.invalidateQueries({ queryKey: [rainNoticesList.name] });
      } catch {
        // failure-policy: the line stays and says it did not go; pressing again sends it again
        setFailed(true);
      } finally {
        setPending(false);
      }
    },
  };
};
