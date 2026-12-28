# Pages in Blood

`guide.html` is the text of [phux.sh/blood](https://phux.sh/blood). `guide/guide.blood` makes it
with [blood-web](https://github.com/anomalyco/blood-web), and `src/pages/blood.astro` puts the
site around it. The file is checked in, so a build of the site needs no Blood.

After a change, with Blood 0.0.23:

```sh
cd blood-web
blood pkg fetch && blood test
blood build guide.main -o target/guide && target/guide > guide.html
```

What the page says comes from phux's docs on the `BLOOD` branch: `recovery.md`,
`blood-desktop.md`, `install-options.md` and `from-1x.md`.
