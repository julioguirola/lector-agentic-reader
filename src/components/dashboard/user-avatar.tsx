"use client";

import * as React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface UserAvatarProps {
  name?: string | null;
  email?: string | null;
  picture?: string | null;
}

export const UserAvatar = React.memo(
  function UserAvatar({ name, email, picture }: UserAvatarProps) {
    return (
      <Avatar className="size-8">
        {picture ? (
          <AvatarImage src={picture} alt="Profile" />
        ) : (
          <AvatarFallback>
            {(name ?? email ?? "U")
              .split(" ")
              .map((part) => part[0])
              .join("")
              .toUpperCase()
              .slice(0, 2)}
          </AvatarFallback>
        )}
      </Avatar>
    );
  },
);
