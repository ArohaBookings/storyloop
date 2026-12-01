# The homepage film

Twenty seconds, silent, with its words on screen. It shows one real note become its real story:
the note and the story are read from the same example the homepage demo plays, so the film cannot
say anything the product did not write.

| File | What it is |
| --- | --- |
| `film.html` | The film as a page. `filmRender(t)` draws the frame at second `t`. Open it in a browser and drag the slider to scrub. |
| `render.mjs` | Photographs 600 frames with Playwright, then encodes them. |
| `encode.swift` | Turns the frames into an H.264 MP4 with AVFoundation (macOS; no ffmpeg needed). |

## The films below the first screen (3 Dec 2026)

| File | Film | Where it plays |
| --- | --- | --- |
| `film-sample.html` | A finished draft first: the statement guides' sample notes, the sample button, the unedited five-outcome draft. 12 s loop, one file per curriculum (au EYLF, nz Te Whāriki, vic VEYLDF, qld QKLG). | Under the drafter on the transition statement guides |
| `film-walkthrough.html` | The sample centre as its leader sees it: rooms, the child with no story this month, one story checked line by line, then the centre offer. 50 s. | /for-centres beside the centre band, and /sample-centre |

Both are played by `components/marketing/GuideFilm.tsx` (config in `lib/guide-film.ts`), which also shows the
first film inside the story guides' proof section. One film per page: `pageFilm()` decides.

```bash
node scripts/film/render.mjs --film sample
node scripts/film/render.mjs --film walkthrough            # reads /sample-centre through walkthrough-data.mts (tsx)
node scripts/film/render.mjs --film walkthrough --date 2027-01-02T09:00:00+13:00   # the offer line as on that day
```

The walkthrough's end card says the centre offer as `centreTrialWordsCapital()` words it on the day of the render
("Free until 31 January" before 1 January 2027). Render it again on or after 1 January 2027 and remove `until` from GUIDE_FILMS.walkthrough in lib/guide-film.ts: until then the film hides itself from that date, so it never shows an offer that has ended.

## Render it again

After the demo's example changes, or after editing `film.html`:

```bash
node scripts/film/render.mjs
```

It writes two variants (`nz` is the Te Whāriki story, `au` the EYLF one), each as a full size file
for desktops, a small one for phones, and a still:

```
public/film/storyloop-nz.mp4         1080 x 1350, about 3 MB
public/film/storyloop-nz-small.mp4    720 x 900, about 1.7 MB
public/film/storyloop-nz-poster.jpg  the still shown before it plays
```

Useful while editing:

```bash
node scripts/film/render.mjs --variant nz --step 30 --frames /tmp/film   # one frame a second, to look at
node scripts/film/render.mjs --frames /tmp/film --encode-only            # encode frames already rendered
```

It needs Playwright (the repo's own, or `.test-local`), the network for the three fonts, and Xcode's
command line tools for `swiftc`.

## Changing what it says

- The scenes and their timing are the `T` and `CAPTIONS` tables near the bottom of `film.html`.
- Every caption is a line the site already makes and can stand behind. Do not add a claim here that
  is not true of the product today.
- The family's reply is the only invented text. It is about the child, never about StoryLoop, and
  the film says "Example from a sample note" throughout.

## A real person, when there is one

The film is not a customer talking, and must never be dressed up as one: a testimonial has to be a
real customer's own words, shown with their agreement. When a real clip exists, fill in
`CUSTOMER_CLIP` in `lib/home-film.ts` (the video, a still, a captions file of exactly what they say,
and a credit line) and the homepage shows it in place of the film.
