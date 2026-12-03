export interface MobileHistoryTransferEntry {
  text: string;
}

export interface MobileHistoryTransferManifest {
  schemaVersion: 1;
  exportedAt: string;
  sections: ['history'];
  includesSelectedText: true;
}

export interface MobileHistoryTransferPackage {
  schemaVersion: 1;
  format: 'kotobaboy-mobile-history';
  exportedAt: string;
  manifest: MobileHistoryTransferManifest;
  entries: MobileHistoryTransferEntry[];
}
