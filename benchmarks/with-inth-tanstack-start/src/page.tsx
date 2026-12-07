import { installPageInteraction } from "@cookiebench/fixture-support";
import { pageHTML } from "@cookiebench/fixture-support/page";
import { useEffect } from "react";

export function Page() {
  useEffect(installPageInteraction, []);
  return <div dangerouslySetInnerHTML={{ __html: pageHTML }} />;
}
