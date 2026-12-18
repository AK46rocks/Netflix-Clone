import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { userSelector } from "../../reducers/userSlice";
import { shareMovieToGroup, subscribeMyGroups } from "../../api/groups";
import { Dialog } from "./GroupDialogs";
import "./Groups.css";

// Share button + group picker. `info` is the TMDB details object of the title.
const ShareMovie = ({ info, mediaType, className = "" }) => {
  const user = useSelector(userSelector);
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState(null);
  const [sentTo, setSentTo] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !user?.uid) return;
    return subscribeMyGroups(user.uid, setGroups, (e) => setError(e.message));
  }, [open, user?.uid]);

  const share = async (g) => {
    setError("");
    try {
      await shareMovieToGroup({ uid: user.uid, displayName: user.displayName || "Member" }, g.id, info, mediaType);
      setSentTo((s) => ({ ...s, [g.id]: true }));
    } catch (e) {
      setError("Couldn't share: " + e.message);
    }
  };

  if (!info) return null;
  return (
    <>
      <button className={className} onClick={() => setOpen(true)} title="Share to a group" aria-label="Share to a group">
        <i className="fa-solid fa-share-nodes"></i>
      </button>
      {open && (
        <Dialog title={`Share “${info.title || info.name}”`} onClose={() => setOpen(false)}>
          {groups === null && <p className="gx__muted">Loading your groups…</p>}
          {groups?.length === 0 && (
            <p className="gx__muted">
              You're not in any group yet. <Link to="/chat">Create or join one</Link> in Chat first.
            </p>
          )}
          <ul className="gx__pick">
            {groups?.map((g) => (
              <li key={g.id}>
                <span>{g.name}<em>{g.memberUids.length} members</em></span>
                {sentTo[g.id] ? (
                  <Link to={`/chat?group=${g.id}`} className="gx__sent">Sent ✓ Open</Link>
                ) : (
                  <button onClick={() => share(g)}>Send</button>
                )}
              </li>
            ))}
          </ul>
          {error && <p className="gx__error">{error}</p>}
        </Dialog>
      )}
    </>
  );
};

export default ShareMovie;
