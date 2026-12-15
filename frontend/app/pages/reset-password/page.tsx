import ResetPasswordForm from "./ResetPasswordForm";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { token, reason } = await searchParams;
  return (
    <ResetPasswordForm
      token={typeof token === "string" ? token : null}
      expired={reason === "expired"}
    />
  );
}
