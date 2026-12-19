import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Navbar from "../../components/Navbar/Navbar";
import { userSelector } from "../../reducers/userSlice";
import { subscribeMyGroups } from "../../api/groups";
import GroupChat from "../../components/Groups/GroupChat";
import { CreateGroupDialog, JoinGroupDialog } from "../../components/Groups/GroupDialogs";
import "../AskAIScreen/AskAIScreen.css";

// /groups            -> group list + empty state
// /groups/:gid       -> that group's chat
// /groups?join=CODE  -> opens the join dialog with the code filled in
const GroupsScreen = () => {
  const user = useSelector(userSelector);
  const uid = user?.uid;
  const { gid } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [groups, setGroups] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dialog, setDialog] = useState(params.get("join") ? "join" : null); // "create" | "join" | null
  const [joinCode] = useState(params.get("join") || "");

  useEffect(() => {
    if (!uid) return;
    return subscribeMyGroups(uid, setGroups, (e) => {
      console.error("groups", e.message);
      setGroups([]);
    });
  }, [uid]);

  const closeDialog = () => {
    setDialog(null);
    if (params.get("join")) setParams({}, { replace: true }); // so a refresh doesn't reopen it
  };
  const enterGroup = (id) => {
    setDialog(null);
    setSidebarOpen(false);
    navigate(`/groups/${id}`, { replace: true });
  };

  const activeGroup = groups?.find((g) => g.id === gid) || null;
  const ownedCount = (groups || []).filter((g) => g.ownerUid === uid).length;

  return (
    <div className="chatScreen">
      <Navbar />
      <div className="chat__layout">
        <aside className={`chat__sidebar${sidebarOpen ? " chat__sidebar--open" : ""}`}>
          <div className="chat__section">
            <div className="chat__sectionHead">
              <span>Your groups</span>
              <span>
                <button onClick={() => setDialog("join")} title="Join with invite code">Join</button>
                <button onClick={() => setDialog("create")} title="Create a group">+ New</button>
              </span>
            </div>
            {groups === null && <p className="chat__historyEmpty">Loading…</p>}
            {groups?.length === 0 && (
              <p className="chat__historyEmpty">Create a group or join one with an invite code.</p>
            )}
            {groups?.map((g) => (
              <div key={g.id} className={`chat__historyItem${g.id === gid ? " active" : ""}`}>
                <button className="chat__historyTitle" onClick={() => enterGroup(g.id)} title={g.name}>
                  <i className="fa fa-user-group" aria-hidden="true"></i> {g.name}
                </button>
              </div>
            ))}
          </div>
        </aside>

        <div className="chat__container container">
          <button className="chat__toggle" onClick={() => setSidebarOpen((o) => !o)}>
            <i className="fa fa-bars" aria-hidden="true"></i> Your groups
          </button>
          {gid ? (
            activeGroup ? (
              <GroupChat group={activeGroup} onLeft={() => navigate("/groups", { replace: true })} />
            ) : (
              <p className="chat__historyEmpty" style={{ padding: 24 }}>
                {groups === null ? "Loading group…" : "You're not in this group."}
              </p>
            )
          ) : (
            <p className="chat__historyEmpty" style={{ padding: 24 }}>
              Pick a group on the left, create one, or join with an invite code.
            </p>
          )}
        </div>

        {dialog === "create" && (
          <CreateGroupDialog ownedCount={ownedCount} onClose={closeDialog} onDone={enterGroup} />
        )}
        {dialog === "join" && (
          <JoinGroupDialog initialCode={joinCode} onClose={closeDialog} onDone={enterGroup} />
        )}
      </div>
    </div>
  );
};

export default GroupsScreen;
