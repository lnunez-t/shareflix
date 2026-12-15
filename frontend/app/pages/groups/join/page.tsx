import JoinClient from "./JoinClient";

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { code } = await searchParams;
  return <JoinClient code={typeof code === "string" ? code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) : ""} />;
}
