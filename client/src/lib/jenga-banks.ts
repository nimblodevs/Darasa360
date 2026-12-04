export interface JengaPesaLinkBankOption {
  code: string;
  name: string;
  altCode?: string;
}

export const JENGA_PESALINK_BANKS: JengaPesaLinkBankOption[] = [
  { code: '68', name: 'Equity Bank Kenya', altCode: '40468000' },
  { code: '01', name: 'KCB Bank Kenya', altCode: '40401000' },
  { code: '11', name: 'Co-operative Bank of Kenya', altCode: '40411000' },
  { code: '07', name: 'NCBA Bank Kenya', altCode: '40407000' },
  { code: '03', name: 'Absa Bank Kenya', altCode: '40403000' },
  { code: '02', name: 'Standard Chartered Bank Kenya', altCode: '40402000' },
  { code: '31', name: 'Stanbic Bank Kenya', altCode: '40431000' },
  { code: '57', name: 'I&M Bank Kenya', altCode: '40457000' },
  { code: '63', name: 'Diamond Trust Bank (DTB)', altCode: '40463000' },
  { code: '70', name: 'Family Bank Kenya', altCode: '40470000' },
  { code: '12', name: 'National Bank of Kenya', altCode: '40412000' },
  { code: '19', name: 'Bank of Africa Kenya', altCode: '40419000' },
];

export function formatJengaBankLabel(bankCode: string): string {
  const found = JENGA_PESALINK_BANKS.find(
    (b) => b.code === bankCode || b.altCode === bankCode
  );
  return found ? `${found.name} (${bankCode})` : `Bank Code ${bankCode}`;
}
