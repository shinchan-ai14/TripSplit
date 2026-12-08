'use client';

import { useTransition } from 'react';
import { signOut, switchAccount } from '@/app/(auth)/actions';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { MoreVertical, Repeat, LogOut } from 'lucide-react';

/**
 * Three-dot button in the top-right corner. Opens a menu with the signed-in
 * user's details, Switch account and Log out.
 */
export default function UserMenu({ displayName, email }: { displayName: string; email: string | null }) {
  const [isPending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Account menu" disabled={isPending}>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <p className="font-medium text-foreground">{displayName}</p>
          {email && <p className="truncate text-xs font-normal text-muted-foreground">{email}</p>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={isPending}
          onSelect={() => startTransition(async () => { await switchAccount(); })}
        >
          <Repeat className="h-4 w-4" /> Switch account
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={isPending}
          className="text-destructive focus:text-destructive"
          onSelect={() => startTransition(async () => { await signOut(); })}
        >
          <LogOut className="h-4 w-4" /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
