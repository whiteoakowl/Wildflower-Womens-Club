# Format of the badge content files
One file per category. `@ key` names the category (see `scripts/build-expansion.mjs`). Each badge starts with `#`:

    # slug | Name | b/i/a | hours min-max | in/out/both | location | cost min-max | s/e/r/q/i | interests | skills | seasons
    D short description        M mission                 F certificate words
    B background or history (repeat for paragraphs)      T materials; separated; by semicolons
    V term = meaning; term = meaning                     O learning objectives; ...
    K Skill title: teaching text (repeat)                R Required step: details (repeat)
    G Project title: instructions (repeat)               C Optional challenge: details (repeat)
    E interesting fact (repeat)                          L how this helps in real life
    S safety note                                        Q Question? wrong / *right / wrong ! why
    X before you start (optional)
    W Worksheet title > short instructions, then its parts on lines that start with `+`

Worksheet parts (the admin guide editor uses the same words): `Prompt | 6`, `table: A, B | 8`, `table: A, B | Row; Row`,
`match: term = meaning; ...`, `fill: The ____ holds water | soil`, `draw: Prompt | 8`, `check: item; item`, `card: Field; Field | 2`.
