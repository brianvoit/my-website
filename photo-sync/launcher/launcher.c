// "Photo Sync for Website": a tiny app that starts the sync.
//
// macOS grants Full Disk Access to an app, and the programs that app starts inherit it.
// Running the sync through this named app means System Settings lists "Photo Sync for
// Website" instead of "python3.12", and the permission survives Homebrew upgrading Python.
//
// It runs <photo-sync>/.venv/bin/python -m photo_sync [arguments], from the folder that
// holds the app, and exits with the sync's exit code. build.sh builds it.

#include <libgen.h>
#include <limits.h>
#include <mach-o/dyld.h>
#include <signal.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

extern char **environ;
static pid_t child = 0;

static void forward(int sig) {
  if (child > 0) kill(child, sig);
}

int main(int argc, char *argv[]) {
  char exe[PATH_MAX], real[PATH_MAX];
  uint32_t size = sizeof exe;
  if (_NSGetExecutablePath(exe, &size) != 0 || !realpath(exe, real)) {
    fprintf(stderr, "Photo Sync for Website: can't find its own location\n");
    return 1;
  }
  // real = <dir>/Photo Sync for Website.app/Contents/MacOS/<binary>; go up four levels.
  char *dir = real;
  for (int i = 0; i < 4; i++) dir = dirname(dir);
  char folder[PATH_MAX];
  strlcpy(folder, dir, sizeof folder);

  char python[PATH_MAX];
  snprintf(python, sizeof python, "%s/.venv/bin/python", folder);
  if (access(python, X_OK) != 0) {
    fprintf(stderr, "Photo Sync for Website: %s is missing. Set up the Python environment (see README).\n", python);
    return 1;
  }
  if (chdir(folder) != 0) {
    perror("Photo Sync for Website: chdir");
    return 1;
  }

  char **args = calloc((size_t)argc + 3, sizeof *args);
  args[0] = python;
  args[1] = "-m";
  args[2] = "photo_sync";
  for (int i = 1; i < argc; i++) args[i + 2] = argv[i];

  signal(SIGTERM, forward);
  signal(SIGINT, forward);
  signal(SIGHUP, forward);

  int err = posix_spawn(&child, python, NULL, NULL, args, environ);
  if (err != 0) {
    fprintf(stderr, "Photo Sync for Website: couldn't start Python (%s)\n", strerror(err));
    return 1;
  }
  int status = 0;
  while (waitpid(child, &status, 0) < 0) {}
  if (WIFEXITED(status)) return WEXITSTATUS(status);
  return 128 + (WIFSIGNALED(status) ? WTERMSIG(status) : 0);
}
