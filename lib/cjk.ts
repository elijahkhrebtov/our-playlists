// Japanese, Chinese and Korean words. Every function returns a dictionary form
// that maps to itself, or an empty string for service words.
const list = (text: string) => new Set(text.trim().split(/\s+/));
const pairs = (text: string) =>
  new Map(
    text
      .trim()
      .split(/\s+/)
      .map((pair) => pair.split(":") as [string, string]),
  );

const han = list(`
何 今 君 僕 私 俺 我 誰 僕ら 僕達 僕たち 君達 私達 私たち 俺達 俺たち 誰か 誰も 誰に お前 貴方 貴女 彼 彼女 自分 自身
無い 無く 無 中 事 前 上 下 方 時 頃 所 為 様 達 物 者 度 全て 全部 一緒 一つ 二つ 一 二 三 言う 行く 来る 出す 出る 込む
上げる 下げる 付ける 成る 居る 有る 出来る 出来 最後 最初 次 何も 何か 何処 何度 其 此 等 的 本当 訳 他 同じ 以上 後 内 間 今日 未だ 又
你 妳 您 他 她 它 我們 我们 你們 你们 他們 他们 自己 了 是 在 有 都 也 就 不 没 沒 没有 沒有 不是 還 还 再 又 很 太 最 更 只 才 已 已經 已经
這 这 那 哪 這個 这个 那個 那个 這樣 这样 那樣 那样 怎樣 怎样 怎麼 怎么 什麼 什么 誰 谁 吧 嗎 吗 呢 啊 哦 啦 嘿 喔 呀 着 著 過 过 過的 过的
和 與 与 跟 把 被 讓 让 給 给 對 对 從 从 到 向 為 为 因為 因为 所以 但 但是 可是 如果 如何 卻 却 而 且 或 當 当 像 用 會 会 能 可以 要 想要
去 来 來 說 说 得 地 之 所有 一個 一个 一樣 一样 一直 一直在 每 每個 每个 多 多少 不管 不要 不會 不会 不能 不再 不停 開始 开始 只剩 条 條 遍 套 量 次 個 个 些 里 裡 裏 未 曾 相 后 後
キミ ボク オレ アナタ ワタシ ココ ソコ ナニ コト モノ ダメ ラララ ララ ラ ナナナ オー イェー イエー ヘイ ウォー アア ア ハ ハハ`);

// The segmenter cuts endings off, which leaves bare verb stems.
const japanese = pairs(`
見:見る 知:知る 消:消える 探:探す 笑:笑う 泣:泣く 聞:聞く 聴:聴く 終:終わる 抱:抱く 輝:輝く 閉:閉じる 壊:壊れる 変:変わる
忘:忘れる 生:生きる 思:思う 溶:溶ける 離:離れる 叫:叫ぶ 狂:狂う 失:失う 呼:呼ぶ 揺:揺れる 続:続く 想:想う 強:強い 弱:弱い 遠:遠い 近:近い
走:走る 歩:歩く 待:待つ 信:信じる 願:願う 眠:眠る 触:触れる 伝:伝える 届:届く 落:落ちる 飛:飛ぶ 開:開く 始:始まる 止:止まる 越:越える 追:追う
言:言う 行:行く 来:来る 出:出る 込:込む 上:上 下:下 付:付ける 成:成る 居:居る 有:有る 無:無い 話:話す 読:読む 書:書く 持:持つ 感:感じる 流:流れる
重:重ねる 繋:繋ぐ 描:描く 染:染まる 咲:咲く 散:散る 隠:隠す 迷:迷う 裂:裂く 燃:燃える 降:降る 愛:愛 歌:歌 好:好き 美:美しい 新:新しい 悲:悲しい 優:優しい
冷:冷たい 深:深い 高:高い 長:長い 暗:暗い 痛:痛い 苦:苦しい 寂:寂しい 淋:淋しい 楽:楽しい 嬉:嬉しい 怖:怖い 熱:熱い 赤:赤い 青:青い 白:白い 黒:黒い 答:答え 傷:傷`);

export function hanWord(token: string) {
  if (/^[\p{Script=Hiragana}ー]+$/u.test(token)) return "";
  if (/^[\p{Script=Katakana}ー]+$/u.test(token))
    return token.length < 2 || han.has(token) ? "" : token;
  // Chinese pronouns stick to the next word.
  const word = token.replace(/^[我你妳他她它](?=\p{Script=Han})/u, "");
  if (han.has(token) || han.has(word)) return "";
  const stem = word.replace(/\p{Script=Hiragana}+$/u, "");
  const form = japanese.get(stem) ?? word;
  return han.has(form) ? "" : form;
}
export const hanKey = (form: string) =>
  form.replace(/(?<=\p{Script=Han})\p{Script=Hiragana}+$/u, "");

const korean = list(`
나 너 내 네 니 난 넌 날 널 내가 네가 니가 너가 나를 너를 나의 너의 내게 네게 나는 너는 나도 너도 내겐 네겐 나만 너만 나와 너와 나에게 너에게 나랑 너랑 나일 우리 우린 우릴 우리의 저 제 제가 전 절 그 그녀
그대 당신 누구 누가 누군가 누구도 누군 아무 아무도 아무것도 모두 모든 전부 다 다들 둘 하나 한 두 세 번 또 더 덜 안 못 잘 좀 꼭 딱 막 참 너무 정말 진짜 그냥 그저 바로 다시 다신 이미 벌써 아직 아직도 항상 언제나 늘 계속 자꾸
절대 제발 마치 어쩌면 어차피 결국 점점 조금 조금씩 조금만 가끔 매일 매번 어느새 문득 함께 같이 홀로 서로 없이 이 그 저 이런 그런 저런 어떤 이렇게 그렇게 어떻게 이대로 그대로 대로 이건 그건 저건 이게 그게 저게 이걸 그걸 뭐 뭘 뭔가 무슨 왜 어때 어디 어디든 언제 여기 거기 저기
이제 이젠 이제는 지금 오늘 때 땐 채 채로 듯 듯이 줄 수 것 거 게 건 걸 걸까 거야 거지 것만 것도 테니 만큼 따윈 때문 위해 위한 향해 대해 속 안 위 앞 뒤 옆 밖 안의 속의 밖의 위로 어서 오직 버린 떠 속에 안에 위에 앞에 뒤에 옆에 밖에 곁 곁에 중 단 순 채 일
있어 있는 있지 있다 있다면 있을 있고 있게 있잖아 있어도 있었 있던 있네 있을까 없어 없는 없지 없다 없네 없을 없게 없고 없던 없잖아 없어도 해 하 하는 하고 하면 하지 하지만 할 한다 했어 했던 했지 해도 해줘 해봐 하게 하네 하자 해야 하던 하나요 돼 되 되는 된 될 되어 됐어 되면 되고
아냐 아닌 아니 아니야 아니라 아니면 않아 않는 않고 않을 않게 않아도 말고 마 못해 못한 그래 그래도 그래서 그러나 그런데 근데 그리고 그러니 그러니까 또한 만약 혹시 괜찮아 싶어 싶은 싶지 싶다 같은 같아 같아서 같지 같던 다른 줘 줄게 줄래 주는 주고 준 와 와서 오 오는 오면 온 올 왔어 가 가는 가고 가면 가자 간 갈 갔어 가서 가도
네 예 응 음 어 아 오 우 야 워 와우 헤이 라 랄라 랄라라 나나나 하하 우우 예예 자 이봐 많은 많이 멀리 크게 쉽게 맘대로 마음대로 끝까지`);

const verbs: [RegExp, string][] = [
  [/^(원해|원하|원한|원했|원할)/, ""],
  [
    /^(봐|봤|보고|보면|보여|보이|보는|볼|본|보자|보지|보니|보다|바라보|바라봐|바라본)/,
    "보다",
  ],
  [/^(알아|알고|알지|알잖|알았|알면|알게|알려|알다|아는)/, "알다"],
  [/^(몰라|모르|몰랐|모른|모를)/, "모르다"],
  [/^(말해|말하|말했|말할|말한)/, "말"],
  [/^(좋아|좋은|좋다|좋고|좋겠|좋을|좋지)/, "좋다"],
  [/^(싫어|싫은|싫다|싫증)/, "싫다"],
  [/^(잡아|잡고|잡은|잡을|잡다|붙잡)/, "잡다"],
  [/^(떠나|떠난|떠날|떠났)/, "떠나다"],
  [/^(울어|울고|울지|우는|울다|울었|울려)/, "울다"],
  [/^웃/, "웃다"],
  [/^죽/, "죽다"],
  [/^(살아|살고|사는|살다|살았|살게|살지)/, "살다"],
  [/^믿/, "믿다"],
  [/^잊/, "잊다"],
  [/^(기다리|기다려|기다린|기다릴|기다렸)/, "기다리다"],
  [/^(멈춰|멈추|멈출|멈춘|멈췄)/, "멈추다"],
  [/^(느껴|느끼|느낀|느낌|느꼈)/, "느끼다"],
  [/^(맘|마음)/, "마음"],
  [/^깊/, "깊다"],
  [/^새로[운워]/, "새롭다"],
  [/^깨[워우운]/, "깨우다"],
  [/^(걸어|걷)/, "걷다"],
  [/^(불러|부르|부른|불렀)/, "부르다"],
  [/^(돌아|돌고|도는)/, "돌다"],
  [/^(사라져|사라지|사라진|사라질)/, "사라지다"],
];
const whole = list("고양이 어린이 이야기 노래 바다 파도 나이 아이 사이");

// Particles depend on whether the previous syllable ends in a consonant.
function particle(word: string) {
  const rest = word.replace(
    /(에게서|에게|에서|에는|에도|에선|까지|부터|처럼|마다|조차|으로|이라|들|에|의|은|는|이|가|을|를|과|와|도|만|로)$/,
    "",
  );
  if (!rest || rest === word) return word;
  const ending = word.slice(rest.length);
  const closed = (rest.charCodeAt(rest.length - 1) - 0xac00) % 28 > 0;
  if (/^(은|이|을|과|으로|이라)$/.test(ending) && !closed) return word;
  if (/^(는|가|를|와)$/.test(ending) && closed) return word;
  if (/^(도|만|로|들|와|과|의)$/.test(ending) && rest.length < 2) return word;
  return rest;
}
export function koreanWord(token: string) {
  let word = token;
  for (;;) {
    if (korean.has(word)) return "";
    if (whole.has(word)) return word;
    const verb = verbs.find(([pattern]) => pattern.test(word));
    if (verb) return verb[1];
    // Nouns with the verb "to do": 기억해 and 기억하는 are both 기억.
    const noun = word.replace(/(?<=..)(해|하|했|한|할|함|히).{0,3}$/, "");
    const next = particle(noun);
    if (next === word) return word;
    word = next;
  }
}

const segmenters = {
  ja: new Intl.Segmenter("ja", { granularity: "word" }),
  zh: new Intl.Segmenter("zh", { granularity: "word" }),
};
export function splitHan(text: string, language: "ja" | "zh") {
  return [...segmenters[language].segment(text)].map((s) => s.segment);
}
