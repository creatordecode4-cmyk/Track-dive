plugins {
    id("com.android.application")
}

android {
    namespace = "app.vercel.trackdive"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.vercel.trackdive"
        minSdk = 26 // the first version with this kind of overlay window
        targetSdk = 36
        // Every GitHub Actions run gets a higher number, so Android accepts it as an update.
        versionCode = providers.environmentVariable("GITHUB_RUN_NUMBER").orElse("1").get().toInt()
        versionName = "4.$versionCode"
    }
}

// The bubble runs the website's own rules, so there is only one copy of them.
abstract class WebFiles : DefaultTask() {
    @get:InputFiles
    abstract val files: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val output: DirectoryProperty

    @TaskAction
    fun copy() = files.forEach { it.copyTo(output.file(it.name).get().asFile, overwrite = true) }
}
val webFiles = tasks.register<WebFiles>("webFiles") {
    files.from(listOf("parser.js", "config.js", "ask.js", "chat.css").map { rootProject.file("../$it") })
}
androidComponents.onVariants { it.sources.assets?.addGeneratedSourceDirectory(webFiles, WebFiles::output) }
