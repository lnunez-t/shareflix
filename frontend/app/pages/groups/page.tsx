import GroupsClient from "./GroupsClient";

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { new: create, join } = await searchParams;
  return <GroupsClient initialSheet={create === "1" ? "create" : join === "1" ? "join" : null} />;
}
