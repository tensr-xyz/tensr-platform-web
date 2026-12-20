import { redirect } from 'next/navigation';

/** Old collaboration join links open the new app. Co-editing lives on Report. */
export default function CollaborateRedirect() {
  redirect('/flow');
}
