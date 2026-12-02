import type { ReactNode } from "react";

const PageMeta = ({
  title,
  description,
}: {
  title: string;
  description: string;
}) => (
  <>
    <title>{title}</title>
    <meta name="description" content={description} />
  </>
);

export const AppWrapper = ({ children }: { children: ReactNode }) => (
  <>{children}</>
);

export default PageMeta;