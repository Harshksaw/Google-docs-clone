"use client";

import { LogOut } from "lucide-react";
import { signOut } from "@/app/sign-in/actions";
import { Avatar } from "./Avatar";

type Props = {
  user: { id: string; name: string };
  /** Runs first; return false to stay signed in (for example, when unsaved work could be lost). */
  beforeSignOut?: () => Promise<boolean>;
};

export function UserMenu({ user, beforeSignOut }: Props) {
  return (
    <div className="user-menu">
      <Avatar user={user} />
      <span className="user-name">{user.name}</span>
      <form
        action={signOut}
        onSubmit={async (event) => {
          if (!beforeSignOut) return;
          event.preventDefault();
          if (await beforeSignOut()) await signOut();
        }}
      >
        <button className="icon-button" title="Sign out" aria-label="Sign out">
          <LogOut size={17} />
        </button>
      </form>
    </div>
  );
}
