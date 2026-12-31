// Test only, never released: a speech service that "hears" whatever the test wrote.
plugins {
    id("com.android.application")
}

android {
    namespace = "app.vercel.trackdive.fakevoice"
    compileSdk = 36
    defaultConfig {
        minSdk = 26
        targetSdk = 36
    }
}
