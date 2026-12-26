import Matches from "../../../matches";
export const metadata = { title: "Совпадения · Наша сотня" };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ parts?: string[] }>;
  searchParams: Promise<{ with?: string | string[] }>;
}) {
  const { parts = [] } = await params;
  const targets = (await searchParams).with;
  return (
    <Matches
      key={JSON.stringify([parts, targets])}
      parts={parts}
      targets={typeof targets === "string" ? targets.split(",") : []}
    />
  );
}
