// Temporary page for a screen that its module owner has not built yet.
import { Card, CardContent, PageHeader } from '@/components/ui';

type PlaceholderPageProps = {
  title: string;
  description: string;
};

/** Page header plus a note that the screen is coming. Replace the page when the module is built. */
export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card>
        <CardContent className="py-12 text-center text-sm text-slate-500">
          This screen is not built yet.
        </CardContent>
      </Card>
    </>
  );
}
