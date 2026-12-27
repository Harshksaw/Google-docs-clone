import { LogOut } from "lucide-react";
import { signOut } from "@/app/sign-in/actions";
import { Avatar } from "./Avatar";

export function UserMenu({ user }: { user: { id: string; name: string } }) {
  return (
    <div className="user-menu">
      <Avatar user={user} />
      <span className="user-name">{user.name}</span>
      <form action={signOut}>
        <button className="icon-button" title="Sign out" aria-label="Sign out">
          <LogOut size={17} />
        </button>
      </form>
    </div>
  );
}
