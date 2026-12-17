import { useEffect, useState } from "react";

// True while the Bootstrap modal with this id is open. Lets a modal mount its <iframe> only when it is
// shown, so the video stops when the modal closes and nothing loads in the background on page view.
export default function useModalOpen(id) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = document.getElementById(id);
    if (!el) return;
    const onShow = () => setOpen(true);
    const onHidden = () => setOpen(false);
    el.addEventListener("show.bs.modal", onShow);
    el.addEventListener("hidden.bs.modal", onHidden);
    return () => {
      el.removeEventListener("show.bs.modal", onShow);
      el.removeEventListener("hidden.bs.modal", onHidden);
    };
  }, [id]);

  return open;
}
