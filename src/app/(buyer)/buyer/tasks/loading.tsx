import { SkeletonTablePage } from "@/components/ui/Skeleton";
export default function Loading() {
  return (
    <SkeletonTablePage
      rows={5}
      cols={6}
      filterCount={1}
    />
  );
}
