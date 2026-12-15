"use client";

import AppShell from "@/components/AppShell";
import MobileHeader from "@/components/MobileHeader";
import { JoinGroupForm } from "../GroupsClient";

/** Page ouverte depuis un lien d'invitation : /pages/groups/join?code=XXXXXXXX */
export default function JoinClient({ code }: { code: string }) {
  return (
    <AppShell>
      <MobileHeader back="/pages/home" title="Rejoindre un groupe" subtitle="Tu as été invité·e à rejoindre un groupe ShareFlix." />
      <JoinGroupForm initialCode={code} />
    </AppShell>
  );
}
