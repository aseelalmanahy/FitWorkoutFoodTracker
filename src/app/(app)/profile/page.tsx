import { requireProfile } from "@/lib/server/profile";
import { profileToValues } from "@/lib/server/serialize";
import { LegalLinks } from "@/components/legal-links";
import { ProfileForm } from "@/components/profile/profile-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { isAdmin } from "@/lib/server/admins";
import { InstallHelp } from "@/components/pwa/install-help";
import { AppVersion } from "@/components/pwa/new-version";
import { AccountActions } from "./account-actions";
import { Page } from "@/components/page";
import { nutritionEnabled } from "@/lib/server/release-scope";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { user, profile } = await requireProfile();
  return (
    <Page width="medium">
      <PageHeader title="Profile" subtitle={user.email} />
      <ProfileForm initial={profileToValues(profile)} submitLabel="Save changes" nutrition={nutritionEnabled()} />
      {/* Feedback is in the bottom bar on every page, so Profile doesn't repeat it. Only the admin's review link stays. */}
      {isAdmin(user.id) && (
        <div className="my-6 flex flex-wrap gap-2">
          <ButtonLink href="/admin/feedback" variant="ghost" data-testid="admin-feedback-link">Feedback review</ButtonLink>
        </div>
      )}
      <InstallHelp />
      <AccountActions />
      <LegalLinks />
      <AppVersion />
    </Page>
  );
}
