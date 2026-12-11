suppressPackageStartupMessages(library(jsonlite))
p <- fromJSON(paste(readLines(file('stdin'), warn=FALSE), collapse='\n'), simplifyVector=TRUE)
if (isTRUE(p$sparse)) .libPaths(c(p$sparse_library, .libPaths()))
suppressPackageStartupMessages(library(quanteda))
suppressPackageStartupMessages(library(quanteda.textmodels))
set.seed(p$seed)
names(p$texts) <- p$units
x <- dfm(tokens(p$texts, what='fastestword'))
x <- dfm_trim(x, min_termfreq=1)
if (nfeat(x) < 2 || any(ntoken(x) == 0)) stop('Insufficient vocabulary')
if (p$method == 'wordscores') {
  y <- rep(NA_real_, length(p$units))
  names(y) <- p$units
  for (id in names(p$references)) y[id] <- as.numeric(p$references[[id]])
  fit <- textmodel_wordscores(x, y=y, scale='linear')
  estimates <- predict(fit, newdata=x)
  positions <- as.numeric(estimates)
} else {
  direction <- match(p$direction, p$units)
  args <- list(x=x)
  if (length(direction) == 2) args$dir <- direction
  if (isTRUE(p$sparse)) {
    if (!"sparse" %in% names(formals(quanteda.textmodels::textmodel_wordfish))) {
      stop("Wordfish sparse runtime missing sparse solver")
    }
    RcppParallel::setThreadOptions(numThreads=1L)
    args$sparse <- TRUE
    args$svd_sparse <- FALSE
  }
  fit <- do.call(textmodel_wordfish, args)
  positions <- as.numeric(fit$theta)
}
out <- list(positions=data.frame(unit=p$units, position=positions), versions=list(R=R.version.string, quanteda=as.character(packageVersion('quanteda')), quanteda.textmodels=as.character(packageVersion('quanteda.textmodels'))))
cat(toJSON(out, auto_unbox=TRUE, na='null', digits=15))
