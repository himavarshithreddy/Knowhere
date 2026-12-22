package app.knowhere.space

import android.app.Application
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.local.ThemePreferences
import app.knowhere.space.data.remote.NetworkModule
import androidx.work.Configuration
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.data.repository.DataRepository
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.updater.UpdateManager
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory

class KnowhereApp : Application(), Configuration.Provider, SingletonImageLoader.Factory {

    lateinit var networkModule: NetworkModule
        private set

    lateinit var themePreferences: ThemePreferences
        private set

    lateinit var offlineDatabase: OfflineDatabase
        private set

    lateinit var authRepository: AuthRepository
        private set

    lateinit var dataRepository: DataRepository
        private set

    lateinit var updateManager: UpdateManager
        private set

    override fun onCreate() {
        super.onCreate()
        instance = this
        networkModule = NetworkModule(this)
        themePreferences = ThemePreferences(this)
        offlineDatabase = OfflineDatabase(this, networkModule.json)
        authRepository = AuthRepository(
            context = this,
            api = networkModule.api,
            cookieJar = networkModule.cookieJar,
            json = networkModule.json
        )
        dataRepository = DataRepository(
            context = this,
            api = networkModule.api,
            offlineDb = offlineDatabase,
            json = networkModule.json
        )
        updateManager = UpdateManager(
            context = this,
            client = networkModule.okHttpClient,
            json = networkModule.json
        )
        ReminderWorker.ensureChannel(this)
        ReminderWorker.schedulePeriodic(this)
        ShareShortcuts.sync(this, emptyList())
    }

    override val workManagerConfiguration: Configuration =
        Configuration.Builder().build()

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        return ImageLoader.Builder(context)
            .components {
                add(OkHttpNetworkFetcherFactory(callFactory = { networkModule.okHttpClient }))
            }
            .build()
    }

    companion object {
        lateinit var instance: KnowhereApp
            private set
    }
}
