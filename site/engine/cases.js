// 回歸考題：客人回報過、或曾經弄錯過的情況。每次改規則都要全部通過才能發布。
// a 是以前付過的，b 是這次要付的，want 是應該要有的結果（擋 = hold 或 check）。
const c = (id, what, a, b, want) => ({ id, what, a: [].concat(a), b, want });
const p = (o) => ({ vendor: '測試廠商甲', vendorId: '', taxId: '', inv: '', invDate: 20000, payDate: 20030, amount: 1234500, ref: null, cur: '', acct: '', memo: '', ...o });
const old = [1, 2, 3].map((k) => p({ inv: 'K' + k * 1711, acct: '990-111122223333', amount: 1000000 + k * 7700, payDate: 19900 + k * 31, invDate: 19870 + k * 31 }));
export const CASES = [
  c('C01', '同一張帳單輸入兩次', p({ inv: 'AB-12345678' }), p({ inv: 'AB-12345678', payDate: 20060 }), '擋'),
  c('C02', '單號少了橫線', p({ inv: 'AB-12345678' }), p({ inv: 'ab12345678', payDate: 20060 }), '擋'),
  c('C03', 'O 和 0 看錯', p({ inv: 'INV-10425' }), p({ inv: 'INV-1O425', payDate: 20060 }), '擋'),
  c('C04', '重寄的帳單多一個 A', p({ inv: 'INV-10425' }), p({ inv: 'INV-10425A', payDate: 20060 }), '擋'),
  c('C05', '一筆未稅、一筆含稅', p({ inv: 'INV-10425', amount: 1000000 }), p({ inv: 'INV-10425', amount: 1050000, payDate: 20060 }), '擋'),
  c('C06', '前後連號、金額一樣', p({ inv: 'INV-10425' }), p({ inv: 'INV-10426', payDate: 20060, invDate: 20030 }), '放'),
  c('C07', '每月房租', [0, 1, 2, 3].map((k) => p({ memo: `${k + 1}月份租金`, payDate: 20000 + k * 30, invDate: 19995 + k * 30 })), p({ memo: '5月份租金', payDate: 20120, invDate: 20115 }), '放'),
  c('C08', '收款帳號變了', old, p({ inv: 'K9921', acct: '812-999988887777', payDate: 20040, invDate: 20010 }), '擋'),
  c('C09', '帳號沒變', old, p({ inv: 'K9921', acct: '990-111122223333', payDate: 20040, invDate: 20010 }), '放'),
  c('C10', '付款比帳單多一個 0', p({ inv: 'AB-12345678' }), p({ inv: 'CD-87654321', invDate: 20040, amount: 5000000, ref: 500000, payDate: 20060 }), '擋'),
  c('C11', '扣掉 30 元匯費', p({ inv: 'AB-12345678' }), p({ inv: 'CD-87654321', invDate: 20040, amount: 497000, ref: 500000, payDate: 20060 }), '放'),
  c('C12', '付錯後已經沖銷', [p({ inv: 'AB-12345678' }), p({ inv: 'AB-12345678', amount: -1234500, payDate: 20035 })], p({ inv: 'AB-12345678', payDate: 20060 }), '放'),
  c('C13', '兩家不同公司剛好同金額', p({ inv: 'AB-12345678' }), p({ vendor: '另外一家乙', inv: 'CD-87654321', payDate: 20060 }), '放'),
  c('C14', '名字差一個字的新廠商', p({ vendor: '河晟精密有限公司', inv: 'AB-12345678' }), p({ vendor: '河晟精蜜有限公司', inv: 'CD-87654321', invDate: 20050, amount: 990000, payDate: 20060 }), '擋'),
];
