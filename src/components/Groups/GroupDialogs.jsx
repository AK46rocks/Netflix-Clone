import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { login, userSelector } from "../../reducers/userSlice";
import { saveDisplayName } from "../../api/profile";
import { createGroup, joinGroup, MAX_OWNED_GROUPS } from "../../api/groups";
import "./Groups.css";

// Shared shell + the mandatory "your name" field for accounts that never set one.
const Dialog = ({ title, onClose, children }) => (
  <div className="gx__overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="gx__dialog" role="dialog" aria-modal="true" aria-label={title}>
      <div className="gx__dialogHead">
        <h3>{title}</h3>
        <button className="gx__x" onClick={onClose} aria-label="Close">
          <i className="fa fa-xmark" aria-hidden="true"></i>
        </button>
      </div>
      {children}
    </div>
  </div>
);

const useNameGate = () => {
  const user = useSelector(userSelector);
  const dispatch = useDispatch();
  const needsName = !user?.displayName;
  const [name, setName] = useState("");
  // returns the name to use, saving it on the account first when it was missing
  const resolveName = async () => {
    if (!needsName) return user.displayName;
    const saved = await saveDisplayName(name);
    dispatch(login({ ...user, displayName: saved }));
    return saved;
  };
  return { user, needsName, name, setName, resolveName };
};

const NameInput = ({ gate, disabled }) =>
  gate.needsName ? (
    <label className="gx__field">
      <span>Your name <em>(required — friends will see it in the group)</em></span>
      <input
        value={gate.name}
        onChange={(e) => gate.setName(e.target.value)}
        placeholder="e.g. Aditya"
        maxLength={40}
        disabled={disabled}
        required
      />
    </label>
  ) : null;

export const CreateGroupDialog = ({ onClose, onDone, ownedCount }) => {
  const gate = useNameGate();
  const [groupName, setGroupName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const full = ownedCount >= MAX_OWNED_GROUPS;

  const submit = async (e) => {
    e.preventDefault();
    if (busy || full) return;
    if (groupName.trim().length < 2) return setError("Give your group a name (at least 2 characters).");
    setBusy(true);
    setError("");
    try {
      const displayName = await gate.resolveName();
      const gid = await createGroup(gate.user.uid, groupName, displayName);
      onDone(gid);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog title="Create a group" onClose={onClose}>
      <form onSubmit={submit}>
        {full && <p className="gx__error">You already own {MAX_OWNED_GROUPS} groups, which is the maximum.</p>}
        <label className="gx__field">
          <span>Group name</span>
          <input value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={40}
            placeholder="Friday movie night" disabled={busy || full} autoFocus />
        </label>
        <NameInput gate={gate} disabled={busy} />
        {error && <p className="gx__error">{error}</p>}
        <p className="gx__hint">You can own up to {MAX_OWNED_GROUPS} groups with up to 20 members each. You'll get an invite code to share.</p>
        <button className="gx__primary" type="submit" disabled={busy || full}>
          {busy ? "Creating…" : "Create group"}
        </button>
      </form>
    </Dialog>
  );
};

export const JoinGroupDialog = ({ onClose, onDone, initialCode = "" }) => {
  const gate = useNameGate();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const displayName = await gate.resolveName();
      const gid = await joinGroup(gate.user.uid, code, displayName);
      onDone(gid);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog title="Join with invite code" onClose={onClose}>
      <form onSubmit={submit}>
        <label className="gx__field">
          <span>Invite code</span>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12}
            placeholder="ABCD2345" disabled={busy} autoFocus={!initialCode} className="gx__code" />
        </label>
        <NameInput gate={gate} disabled={busy} />
        {error && <p className="gx__error">{error}</p>}
        <button className="gx__primary" type="submit" disabled={busy || !code.trim()}>
          {busy ? "Joining…" : "Join group"}
        </button>
      </form>
    </Dialog>
  );
};

export { Dialog };
