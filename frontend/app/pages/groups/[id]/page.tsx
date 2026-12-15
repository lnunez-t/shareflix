import GroupClient from "./GroupClient";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const { invite } = await searchParams;
  return <GroupClient id={id} openInvite={invite === "1"} />;
}
