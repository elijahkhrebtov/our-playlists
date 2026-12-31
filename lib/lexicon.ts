import { hanKey, hanWord, koreanWord, splitHan } from "./cjk";
import { glosses } from "./glosses";
import { songKey } from "./music";
import {
  cloudSize,
  topSize,
  type WordCounts,
  type WordData,
  type WordTrack,
} from "./words";

// Function words, interjections and the most generic verbs. They lead every
// song, so a top without this list looks the same for every playlist.
const stop = new Set(
  `a about above after again all almost alone along already also although always am among an and
another any anybody anymore anyone anything anyway are around as at away back be became because become been
before behind being below beneath beside between beyond both but by came can cannot cause come comes coming
could cuz did do does doing done down each either else em enough even ever every everybody everyone
everything few for from gave get gets getting gimme give given gives giving go goes going gone gonna
got gotta had has have having he her here hers herself him himself his how however i if in inside
instead into is it its itself just keep keeps kept lemme let lets like made make makes making many
may maybe me might mine more most much must my myself neither never no nobody none nor not nothing
now of off often on once one ones only onto or other others our ours ourselves out over own
perhaps put quite rather really right said same say saying says shall she should since so
some somebody somehow someone something sometimes somewhere soon still such take taken takes taking
than that the their theirs them themselves then there these they thing things this those though
through till til to together too took toward towards two under until up upon us very wanna want
wanted wants was way ways we well went were what whatever when whenever where wherever whether which
while who whoever whole whom whose why will with within without would yet you your yours yourself
im ive id ill youre youve youll theyre weve dont doesnt didnt cant couldnt wont wouldnt aint isnt
wasnt thats whats theres cos coz tryna outta kinda ya ye yall yer u r n ur dem dis dat da de
oh ooh oooh ohh ah aah ahh aha eh ey ayy ay hey hay uh huh um hmm mm mmm mhm yeah yea yes yep yo nah
na la lala nana doo dum ba bam bum pa ha haha hee ho whoa woah woo wow ow ugh sha shoo tu ta ra ram
а ай ах без более больше бы был была были было быть в вам вами вас ваш ваша ваше ваши вдруг ведь весь
во вокруг вон вот впрочем все всегда всего всей всем всеми всему всех всю вся всё вы где да давай даже
для до другая другие другой других его ее ей ему если есть еще ещё ж же за затем зачем здесь и из
изза или им ими иногда их к каждая каждое каждый как какая какие какое какой ко когда кого ком кому конечно
который которая которое которые кроме кто куда ли либо лишь между меня мне много мной мною мог могла
могли могу могут мое моего моей моем моему мои моим моими моих мой мою моя мы можем можешь может можно
на над надо нам нами нас наш наша наше нашего нашей нашем наши нашим наших нашу не него нее ней нельзя
нем нему нет нету ни нибудь никак никакой никогда никого никому никто никуда ним ними них ничего ничто
но ну нужен нужна нужно о об обо один одна одни одним одних одно одного одной одном одну однако он она
они оно опять от очень перед по под пока после потом потому похоже почему ради почти при про просто против
пусть раз разве с сам сама сами само самой самом самый самая самые свое своего своей своем своему свои
своим своими своих свой свою своя себе себя скоро сейчас слишком словно снова со собой собою совсем
стал стала стали стало столько сколько так такая такие такого такое такой также там твое твоего твоей
твоем твоему твои твоим твоими твоих твой твою твоя те тебе тебя тем теми теперь тех то тобой тобою
тогда того тоже той только том тому тот точно тут ту ты у уж уже хоть хотя через чего чей чем чему
что чтоб чтобы чуть чье чья эта эти этим этими этих это этого этой этом этому этот эту я будет будем
будешь будто будут буду будь будьте равно наверное значит вроде кажется именно типа че чо шо
ой ох ух эй эх ага угу ля лай хей оу йоу йе уо
і й є в у з та що як не ні це цей ця ці ми ви він вона воно вони мене мені ти тебе тобі його її їх
мій моя моє мої твій твоє твої свій своє свої щоб або але бо де коли якщо де ще вже був була було
були буде бути від до для без при про над під так тут там хто нас нам вас вам все всі тільки
je tu il elle on nous vous ils elles le les un une des du au aux et ou où est es suis sont que qui
quoi dans par pour sur sous avec sans ne pas plus moi toi lui leur mon ton mes tes ses ma sa se ce
cette ces ca comme mais si tout tous être avoir ai as ont ete
el los las una unos unas y o del al con por para en es son soy eres estoy esta este esto ese eso
mi mis ti te su sus lo como pero mas más muy yo nos qué porque cuando donde
ich du er sie es wir ihr der das den dem ein eine einen einer und oder aber nicht kein ist bin
bist sind mit für auf aus bei nach von zu zum zur im ins an wie was wer wo wenn dann so nur
auch noch mich mir dich dir sich uns euch mein dein sein
io tu lui lei noi voi gli di che chi non per col nel nella della del sono sei è ho hai ha c'è`
    .split(/\s+/)
    .map((w) => w.replaceAll("ё", "е")),
);

// These are service words only when the rest of the song is in that language.
const homographs = [
  { language: /^(ich|und|nicht|ist)$/, words: ["die", "war", "hat", "man"] },
  { language: /^(que|los|je|est|pas)$/, words: ["sin", "son"] },
];

const english = new Map(
  `men:man women:woman children:child feet:foot knew:know known:know thought:think heard:hear
found:find told:tell felt:feel broke:break broken:break ran:run fell:fall fallen:fall held:hold
stood:stand slept:sleep dreamt:dream sang:sing sung:sing flew:fly wrote:write written:write
bought:buy brought:bring died:die dying:die dies:die lied:lie lying:lie lies:lie tied:tie
changing:change changed:change dancing:dance danced:dance wasted:waste wasting:waste
tasted:taste tasting:taste burnt:burn drove:drive driven:drive woke:wake spoke:speak seen:see saw:see
hated:hate hating:hate evening:evening morning:morning loving:love livin:live`
    .split(/\s+/)
    .map((pair) => pair.split(":") as [string, string]),
);
// Different words that the Russian stemmer would merge. An empty key marks a
// service word.
const families: [RegExp, string][] = [
  [/^(день|денек|дн(я|и|ю|ем|ей|ям|ями|ях))$/, "день"],
  [
    /^(друг(ой|ого|ому|им|ими|их|ую|ая|ие|ое)|кажд.+|люб(ой|ого|ому|ым|ых|ая|ые))$/,
    "",
  ],
  [/^следующ/, ""],
  [/^(лет|год(а|у|ом|ы|ов|ами|ах)?)$/, "год"],
  [
    /^лет(и|ит|им|ишь|ят|я|ать|ай|ает|ают|аю|ал|ала|али|ел|ела|ели|еть)$/,
    "лететь",
  ],
  [/^гор(ю|ит|им|ишь|ят|и|ел|ела|ели|ело|еть)$/, "гореть"],
  [/^горем?$/, "горе"],
  [/^радост/, "радость"],
  [/^радио/, "радио"],
  [/^странн/, "странный"],
  [/^след(ит|им|ишь|ят|ить|и)$/, "следить"],
  [/^пол(е|я|ю|ей|ем|ями|ях)$/, "поле"],
  [/^сто(ит|им|ишь|ят|ю|й|я|ял|яла|яли|яло|ять)$/, "стоять"],
  [/^прост(и|ите|ит|ишь|ят|ить|ил|ила|или)$/, "простить"],
  [/^зна(ю|ешь|ет|ем|ете|ют|й|я|л|ла|ли|ть)$/, "знать"],
  [
    /^бо(юсь|йся|йтесь|ишься|ится|имся|ятся|яться|ялся|ялась|ялись)$/,
    "бояться",
  ],
  [/^жи(ву|вешь|вет|вем|вете|вут|ви|вите|ть|л|ла|ли|ло)$/, "жить"],
];
// The stemmer leaves these alternations apart.
const russian = new Map(
  `любв:любов люд:человек детьм:дет ребенок:дет ребенк:дет сна:сон сны:сон сну:сон сне:сон
сно:сон снов:сон снам:сон снами:сон снах:сон ветр:ветер огн:огон небес:неб сердец:сердц хоч:хот хотел:хот виж:вид любл:люб
друз:друг песен:песн слезинк:слез земел:земл солнышк:солнц стен:стен дожд:дожд дожде:дожд
умр:умира умер:умира кров:кров ноч:ноч мечт:мечт`
    .split(/\s+/)
    .map((pair) => pair.split(":") as [string, string]),
);

function stemEnglish(word: string) {
  const irregular = english.get(word);
  if (irregular) return irregular;
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (/(ss|sh|ch|x|zz)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && /[^sui]s$/.test(w)) w = w.slice(0, -1);
  const ending = w.match(/^(.*[aeiouy].*)(ing|ed)$/);
  if (!ending || ending[1].length < 3 || w.endsWith("eed"))
    return english.get(w) ?? w;
  let base = ending[1];
  if (ending[2] === "ed" && base.endsWith("i")) return base.slice(0, -1) + "y";
  if (/([^aeioulsz])\1$/.test(base)) base = base.slice(0, -1);
  else if (/^[^aeiou]+[aeiou][^aeiouwxy]$|[vc]$|[^n]g$/.test(base)) base += "e";
  return english.get(base) ?? base;
}

// Snowball rules for Russian, with the regions reduced to regular expressions.
function stemRussian(word: string) {
  const irregular = russian.get(word);
  if (irregular) return irregular;
  const family = families.find(([pattern]) => pattern.test(word));
  if (family) return family[1];
  const parts = word.match(/^(.*?[аеиоуыэюя])(.*)$/);
  if (!parts) return word;
  let [, head, rest] = parts;
  const cut = (pattern: RegExp) => {
    const next = rest.replace(pattern, "");
    const changed = next !== rest;
    rest = next;
    return changed;
  };
  if (!cut(/(?:[иы]в(?:ши(?:сь)?)?|(?<=[ая])в(?:ши(?:сь)?)?)$/)) {
    cut(/с[яь]$/);
    if (
      cut(
        /(?:[иы]ми|[ео]го|[ео]му|[иыоея]е|[иыео]й|[иыео]м|[иы]х|[уюое]ю|ая|яя)$/,
      )
    )
      cut(/(?:[иы]вш|ующ|(?<=[ая])(?:ем|нн|вш|ющ|щ))$/);
    else if (
      !cut(
        /(?:[иые]ла|ена|[еу]йте|ите|[иы]ли|[еу]й|[иы]л|[иы]м|ен|[иы]ло|ено|ят|ует|уют|[иы]т|ены|[иы]ть|ишь|ую|ю|(?<=[ая])(?:ла|на|ете|йте|ли|й|л|ем|н|ло|но|ет|ют|ны|ть|ешь|нно))$/,
      )
    )
      cut(
        /(?:иями|[яа]ми|и?ях|и?ям|и?ем|[ео]в|[иь]е|е?и|ии|и?ей|[ои]й|й|ам|ом|ах|[иь]ю|[иь]я|[аеоуыьюя])$/,
      );
  }
  cut(/и$/);
  cut(/ость?$/);
  if (!cut(/ь$/)) {
    cut(/ейше?$/);
    cut(/(?<=н)н$/);
  }
  const stem = head + rest;
  return russian.get(stem) ?? stem;
}

const clean = (word: string) =>
  word
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/^'+/, "")
    .replace(/in'$/, "ing")
    .replace(/'s?$/, "");

// The key joins the forms of one word. Service words have no key.
export function wordKey(word: string) {
  const w = clean(word).replaceAll("ё", "е");
  if (/^\p{Script=Hangul}+$/u.test(w)) return koreanWord(w);
  if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(w))
    return hanKey(hanWord(w));
  if (w.length < 2 || w.includes("'") || stop.has(w)) return "";
  if (/^\p{Script=Latin}+$/u.test(w)) {
    const stem = stemEnglish(w);
    return stop.has(stem) ? "" : stem;
  }
  return /^\p{Script=Cyrillic}+$/u.test(w) ? stemRussian(w) : "";
}

// How many different lines of one song contain each word. A repeated chorus
// counts once, and so does a word repeated inside a single line.
const section =
  /^(\[.*\]|\(?(chorus|verse|bridge|intro|outro|hook|refrain|repeat|instrumental|припев|куплет)[\s\d:.x)]*)$/i;
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+/u;
function split(line: string, language: "ja" | "zh") {
  const parts =
    line
      .toLowerCase()
      .match(
        /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+|\p{Script=Hangul}+|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー])[\p{L}\p{M}'’`´])+/gu,
      ) ?? [];
  return parts.flatMap((part) =>
    cjk.test(part) ? splitHan(part, language) : [part],
  );
}
function dictionaryForm(word: string) {
  if (/^\p{Script=Hangul}+$/u.test(word)) return koreanWord(word);
  return cjk.test(word) ? hanWord(word) : word;
}
export function countWords(lyrics: string): WordCounts {
  const language = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(lyrics)
    ? "ja"
    : "zh";
  const lines = new Map<string, string[]>();
  for (const line of lyrics.normalize("NFC").split(/\r?\n/)) {
    if (section.test(line.trim())) continue;
    const words = split(line, language);
    lines.set(words.join(" ").replaceAll("ё", "е"), words);
  }
  const all = [...lines.values()].flat();
  const skipped = new Set(
    homographs.flatMap(({ language, words }) =>
      all.filter((w) => language.test(w)).length > 4 ? words : [],
    ),
  );
  const counts = new Map<string, number>();
  for (const words of lines.values()) {
    const seen = new Set<string>();
    for (const word of words) {
      const form = dictionaryForm(clean(word));
      const key = wordKey(form);
      if (!key || seen.has(key) || skipped.has(form)) continue;
      seen.add(key);
      counts.set(form, (counts.get(form) ?? 0) + 1);
    }
  }
  return Object.fromEntries(counts);
}

const translations = new Map(
  glosses.map(([word, text]) => [wordKey(word), text]),
);

export function compareWords(lists: Map<string, WordTrack[]>): WordData {
  type Count = { count: number; songs: string[] };
  const forms = new Map<string, Map<string, number>>();
  const lexicons = new Map<string, Map<string, Count>>();
  const profiles: WordData["profiles"] = {};
  for (const [id, tracks] of lists) {
    const unique = new Map<string, { id: string; words: WordCounts | null }>();
    for (const track of tracks) {
      const key = songKey(track);
      if (!unique.get(key)?.words) unique.set(key, track);
    }
    const lexicon = new Map<string, Count>();
    let covered = 0;
    for (const { id: song, words } of unique.values()) {
      const seen = new Set<string>();
      for (const [form, count] of Object.entries(words ?? {})) {
        const key = wordKey(form);
        if (!key) continue;
        const entry = lexicon.get(key) ?? { count: 0, songs: [] };
        entry.count += count;
        if (!seen.has(key)) entry.songs.push(song);
        seen.add(key);
        lexicon.set(key, entry);
        const spellings = forms.get(key) ?? new Map<string, number>();
        spellings.set(form, (spellings.get(form) ?? 0) + count);
        forms.set(key, spellings);
      }
      if (seen.size) covered++;
    }
    lexicons.set(id, lexicon);
    profiles[id] = { total: unique.size, covered, top: null };
  }
  // Show the most common spelling in the collection, the same in every list.
  const label = (key: string) =>
    [...forms.get(key)!].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"),
    )[0][0];
  const tops = new Map<string, number>();
  const candidates = new Set<string>();
  for (const [id, lexicon] of lexicons) {
    const profile = profiles[id];
    if (profile.covered < 5 || profile.covered * 2 < profile.total) continue;
    const ranked = [...lexicon].sort(
      ([x, a], [y, b]) =>
        b.count - a.count ||
        b.songs.length - a.songs.length ||
        x.localeCompare(y, "ru"),
    );
    // Include common words even when a song repeats them on very few lines.
    for (const [key] of [...ranked]
      .sort((a, b) => b[1].songs.length - a[1].songs.length)
      .slice(0, cloudSize))
      candidates.add(key);
    profile.top = ranked.slice(0, topSize).map(([key, entry]) => {
      tops.set(key, (tops.get(key) ?? 0) + 1);
      return { word: label(key), ...entry };
    });
  }
  const matrix: WordData["matrix"] = [];
  const cloud: WordData["cloud"] = [];
  for (const key of tops.keys()) candidates.add(key);
  for (const key of candidates) {
    const count = tops.get(key);
    const counts: Record<string, number> = {};
    const songs: Record<string, string[]> = {};
    for (const [id, lexicon] of lexicons) {
      const entry = lexicon.get(key);
      if (entry && profiles[id].top) {
        counts[id] = entry.count;
        songs[id] = entry.songs;
      }
    }
    const word = label(key);
    if (count) matrix.push({ word, tops: count, counts, songs });
    else cloud.push({ word, songs });
  }
  const sum = (counts: Record<string, number>) =>
    Object.values(counts).reduce((total, n) => total + n, 0);
  matrix.sort((a, b) => b.tops - a.tops || sum(b.counts) - sum(a.counts));
  const translated = Object.fromEntries(
    [...candidates].flatMap((key) => {
      const text = translations.get(key);
      return text ? [[label(key), text]] : [];
    }),
  );
  return { profiles, matrix, cloud, glosses: translated };
}
