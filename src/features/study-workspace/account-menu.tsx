"use client";

import { useState } from "react";
import Link from "next/link";
import { logOutOfWorkspace } from "@/lib/auth/workspace-actions";
import { ChevronDown, History, LogOut, Settings, UserRound } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type StudyAccount = { name: string | null; email: string; image: string | null };

export function AccountMenu({ account }: { account: StudyAccount | null }) {
  const [failedImage, setFailedImage] = useState<string>();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const avatarUrl = account?.image;
  const label = account?.name?.trim() || (account ? account.email.split("@")[0] : "Local workspace");
  const initials = label.trim().split(/\s+/).slice(0, 2)
    .map((part) => Array.from(part)[0]).join("").toLocaleUpperCase();

  async function leave() {
    setSigningOut(true);
    setError("");
    try {
      await logOutOfWorkspace();
      window.location.replace("/login");
    } catch {
      setError("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="account-trigger" aria-label="Account menu" disabled={signingOut}>
          <span className="account-avatar" aria-hidden="true">
            {avatarUrl && failedImage !== avatarUrl ? (
              <img src={avatarUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailedImage(avatarUrl)} />
            ) : account ? initials : <UserRound size={16} />}
          </span>
          <ChevronDown size={14} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="account-menu">
          <DropdownMenuLabel className="account-label">
            <span>{label}</span>
            {account && <small>{account.email}</small>}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/settings"><Settings aria-hidden="true" /> Study settings</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/history"><History aria-hidden="true" /> Learning history</Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void leave()}>
            <LogOut aria-hidden="true" /> Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && <span role="alert" className="account-error">{error}</span>}
    </>
  );
}
