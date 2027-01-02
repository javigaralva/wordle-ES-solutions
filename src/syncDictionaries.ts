import fs from 'fs/promises'
import path from 'path'

type SyncOptions = {
    sourceDirectory: string
    targetDirectory: string
}

async function readDictionary(filePath: string): Promise<string[]> {
    const parsed: unknown = JSON.parse(await fs.readFile(filePath, 'utf8'))
    if (
        !Array.isArray(parsed)
        || parsed.some(word => typeof word !== 'string' || word.length === 0)
    ) {
        throw new Error(`Expected a JSON array of non-empty words in ${filePath}`)
    }
    return parsed
}

export async function syncDictionaries({ sourceDirectory, targetDirectory }: SyncOptions): Promise<void> {
    for (let length = 3; length <= 7; length++) {
        const sourcePath = path.join(sourceDirectory, 'dictionaries', `${length}.json`)
        const targetPath = path.join(targetDirectory, 'src', 'dictionaries', `${length}.json`)
        const sourceWords = await readDictionary(sourcePath)

        if (sourceWords.some(word => [...word].length !== length)) {
            throw new Error(`Dictionary ${sourcePath} contains a word that is not ${length} letters long`)
        }

        const targetWords = await readDictionary(targetPath)
        if (JSON.stringify(sourceWords) === JSON.stringify(targetWords)) {
            console.log(`Dictionary ${length}.json is already up to date`)
            continue
        }

        await fs.writeFile(targetPath, JSON.stringify(sourceWords, null, 2))
        console.log(`Updated dictionary ${length}.json (${sourceWords.length} words)`)
    }
}

if (require.main === module) {
    syncDictionaries({
        sourceDirectory: path.resolve(process.argv[2] ?? 'fetch-wordle-solutions'),
        targetDirectory: process.cwd(),
    }).catch(error => {
        console.error(error)
        process.exitCode = 1
    })
}
