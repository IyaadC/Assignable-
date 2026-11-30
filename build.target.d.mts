export type TargetBrowser = 'chrome' | 'edge' | 'firefox';

export const VALID_TARGETS: TargetBrowser[];

export function resolveTargetBrowser(raw?: string): TargetBrowser;
export function getOutDir(targetBrowser: TargetBrowser): string;

export interface GeneratedManifest {
  manifest_version: 3;
  name: string;
  short_name: string;
  version: string;
  description: string;
  permissions: string[];
  host_permissions: string[];
  action: {
    default_popup: string;
    default_title: string;
    default_icon: Record<number, string>;
  };
  icons: Record<number, string>;
  content_security_policy: {
    extension_pages: string;
  };
  side_panel?: {
    default_path: string;
  };
  sidebar_action?: {
    default_panel: string;
    default_title: string;
    default_icon: Record<number, string>;
  };
  background: {
    service_worker?: string;
    scripts?: string[];
    type: 'module';
  };
  browser_specific_settings?: {
    gecko: {
      id: string;
      strict_min_version: string;
    };
  };
}

export function createManifest(targetBrowser: TargetBrowser): GeneratedManifest;
