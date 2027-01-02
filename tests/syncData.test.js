const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { syncSolutions } = require('../build/syncSolutions')
const { syncDictionaries } = require('../build/syncDictionaries')

async function makeWorkspace(t) {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'wordle-sync-'))
    t.after(() => fs.rm(directory, { recursive: true, force: true }))
    const sourceDirectory = path.join(directory, 'source')
    const targetDirectory = path.join(directory, 'target')
    await fs.mkdir(path.join(sourceDirectory, 'solutions'), { recursive: true })
    await fs.mkdir(path.join(sourceDirectory, 'dictionaries'), { recursive: true })
    await fs.mkdir(path.join(targetDirectory, 'solutions'), { recursive: true })
    await fs.mkdir(path.join(targetDirectory, 'src', 'dictionaries'), { recursive: true })
    return { sourceDirectory, targetDirectory }
}

async function writeJson(filePath, value) {
    await fs.writeFile(filePath, JSON.stringify(value))
}

test('syncs missing current solutions and leaves later IDs unchanged', async t => {
    const { sourceDirectory, targetDirectory } = await makeWorkspace(t)
    await writeJson(path.join(sourceDirectory, 'solutions', 'normal.json'), [
        { id: 1, solution: 'nieve', extras: [] },
        { id: 2, solution: 'hueso', extras: [] },
        { id: 100, solution: 'futuro', extras: [] },
    ])
    await writeJson(path.join(sourceDirectory, 'solutions', 'tildes.json'), [
        { id: 1, solution: 'árbol', extras: [] },
        { id: 2, solution: 'futuro', extras: [] },
    ])
    await writeJson(path.join(targetDirectory, 'solutions', 'solutions-normal.json'), [
        { gameId: 1, word: 'nieve' },
        { gameId: 100, word: 'local-future' },
    ])
    await writeJson(path.join(targetDirectory, 'solutions', 'solutions-accent.json'), [])

    await syncSolutions({
        sourceDirectory,
        targetDirectory,
        now: new Date('2022-03-01T05:00:00.000Z'),
    })

    assert.deepEqual(
        JSON.parse(await fs.readFile(path.join(targetDirectory, 'solutions', 'solutions-normal.json'), 'utf8')),
        [
            { gameId: 1, word: 'nieve' },
            { gameId: 100, word: 'local-future' },
            { gameId: 2, word: 'hueso' },
        ],
    )
    assert.deepEqual(
        JSON.parse(await fs.readFile(path.join(targetDirectory, 'solutions', 'solutions-accent.json'), 'utf8')),
        [{ gameId: 1, word: 'árbol' }],
    )
})

test('reports solution conflicts without writing either file', async t => {
    const { sourceDirectory, targetDirectory } = await makeWorkspace(t)
    await writeJson(path.join(sourceDirectory, 'solutions', 'normal.json'), [
        { id: 1, solution: 'nieve' },
    ])
    await writeJson(path.join(sourceDirectory, 'solutions', 'tildes.json'), [
        { id: 1, solution: 'árbol' },
    ])
    const normalPath = path.join(targetDirectory, 'solutions', 'solutions-normal.json')
    const accentPath = path.join(targetDirectory, 'solutions', 'solutions-accent.json')
    await writeJson(normalPath, [{ gameId: 1, word: 'other' }])
    await writeJson(accentPath, [])
    const originalAccent = await fs.readFile(accentPath, 'utf8')

    await assert.rejects(
        syncSolutions({
            sourceDirectory,
            targetDirectory,
            now: new Date('2022-03-01T05:00:00.000Z'),
        }),
        /Solution sync conflicts:.*gameId 1/s,
    )

    assert.equal(JSON.parse(await fs.readFile(normalPath, 'utf8'))[0].word, 'other')
    assert.equal(await fs.readFile(accentPath, 'utf8'), originalAccent)
})

test('updates only dictionaries 3 through 7', async t => {
    const { sourceDirectory, targetDirectory } = await makeWorkspace(t)
    for (let length = 3; length <= 7; length++) {
        await writeJson(path.join(sourceDirectory, 'dictionaries', `${length}.json`), ['a'.repeat(length)])
        await writeJson(path.join(targetDirectory, 'src', 'dictionaries', `${length}.json`), ['b'.repeat(length)])
    }
    for (let length = 8; length <= 11; length++) {
        await writeJson(path.join(targetDirectory, 'src', 'dictionaries', `${length}.json`), ['keep'])
    }

    await syncDictionaries({ sourceDirectory, targetDirectory })

    for (let length = 3; length <= 7; length++) {
        assert.deepEqual(
            JSON.parse(await fs.readFile(path.join(targetDirectory, 'src', 'dictionaries', `${length}.json`), 'utf8')),
            ['a'.repeat(length)],
        )
    }
    for (let length = 8; length <= 11; length++) {
        assert.deepEqual(
            JSON.parse(await fs.readFile(path.join(targetDirectory, 'src', 'dictionaries', `${length}.json`), 'utf8')),
            ['keep'],
        )
    }
})
