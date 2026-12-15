import ListClient from "./ListClient";

export default async function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListClient id={id} />;
}
